# VERSION: 1.0.4
<#
.SYNOPSIS
    MacroDental -> Klinik-Takip (Supabase) tek yönlü senkronizasyon.
.DESCRIPTION
    Kaynak SALT OKUNURDUR: canlı MySQL'e yalnızca SELECT gönderilir ya da en güncel
    Backup-*.sql yedeği okunur. Windows PowerShell 5.1 dışında bağımlılığı yoktur.

    Dosya UTF-8 BOM ile saklanmalıdır; PowerShell 5.1, BOM yoksa Türkçe karakterleri bozar.
    Yeni sürüm yayınlamak için yalnızca ilk satırdaki VERSION artırılır.

    Yerel durum dosyası (.sync-state.json), kaynaktaki son görülen değerlerin özetini (hash)
    tutar; hasta bilgisi içermez. Böylece yalnızca MacroDental'de gerçekten değişen alanlar
    yazılır, Klinik-Takip'te yapılan düzenleme ve silmeler geri alınmaz.
.EXAMPLE
    powershell -NoProfile -ExecutionPolicy Bypass -File macrodental-sync.ps1 -DryRun -DryRunReportPath rapor.txt
#>
[CmdletBinding()]
param(
    [string]$ConfigPath = '',
    [switch]$DryRun,
    [ValidateSet('auto', 'mysql', 'backup')][string]$SourceMode = 'auto',
    [string]$BackupDir = 'D:\macroyedek',
    [string]$DryRunReportPath = '',
    [switch]$SkipAutoUpdate
)

$ErrorActionPreference = 'Stop'
if (-not $ConfigPath) { $ConfigPath = Join-Path $PSScriptRoot 'sync-config.json' }
$ProgressPreference = 'SilentlyContinue'
# Türkçe Windows'ta I/i dönüşümü regex ve hashtable karşılaştırmalarını bozar; Türkçe işlemler $TR ile yapılır.
[System.Threading.Thread]::CurrentThread.CurrentCulture = [System.Globalization.CultureInfo]::InvariantCulture
try { [Console]::OutputEncoding = [System.Text.Encoding]::UTF8 } catch { }
[Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

$SURUM = ([string](Get-Content -LiteralPath $PSCommandPath -TotalCount 1 -Encoding UTF8)) -replace '^.*VERSION:\s*', ''
$ETIKET = '[MacroDental]'
$TR = [System.Globalization.CultureInfo]::GetCultureInfo('tr-TR')
$UTF8 = New-Object System.Text.UTF8Encoding($false)
$TARIH_RE = '^\d{4}-\d{2}-\d{2}$'
$STATE_PATH = Join-Path $PSScriptRoot '.sync-state.json'
$UPDATE_STAMP_PATH = Join-Path $PSScriptRoot '.last_update_check'
$LOG_PATH = Join-Path $PSScriptRoot 'macrodental-sync.log'
# Bu süreden kısa isimsiz kutular vardiya değil, kısa bloktur (ör. 17:30 / 30 dk).
$VARDIYA_MIN_DAKKA = 120
# Yapılandırma dosyası olmadan yapılan dry-run için.
$VARSAYILAN_DOKTORLAR = @('DOK-2026-09-10-14-14-28-0601', 'DOK-2026-09-10-14-13-35-0581', 'DOK-2023-08-29-14-30-44-0375')

# ---------------------------------------------------------------------
# GENEL YARDIMCILAR
# ---------------------------------------------------------------------
# Günlüğe hasta bilgisi yazılmaz; yalnızca sayılar ve hata kodları.
function Write-SyncLog([string]$Mesaj, [string]$Seviye = 'BILGI') {
    $satir = '{0} [{1}] {2}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Seviye, $Mesaj
    Write-Host $satir
    try {
        if ((Test-Path -LiteralPath $LOG_PATH) -and (Get-Item -LiteralPath $LOG_PATH).Length -gt 1MB) {
            Move-Item -LiteralPath $LOG_PATH -Destination ($LOG_PATH -replace '\.log$', '.1.log') -Force
        }
        [System.IO.File]::AppendAllText($LOG_PATH, $satir + "`r`n", $UTF8)
    } catch { }
}

function Get-Prop($Nesne, [string]$Ad, $Varsayilan = '') {
    if ($null -eq $Nesne) { return $Varsayilan }
    $p = $Nesne.PSObject.Properties[$Ad]
    if ($null -eq $p -or $null -eq $p.Value) { return $Varsayilan }
    return $p.Value
}

# Boş ya da örnek dosyadan kalma "<...>" değerleri tanımsız sayılır.
function Get-Ayar($Config, [string]$Ad, [string]$Varsayilan = '') {
    $v = ([string](Get-Prop $Config $Ad '')).Trim()
    if ($v -eq '' -or $v -match '<[^>]+>') { return $Varsayilan }
    return $v
}

function Test-Guid([string]$Deger) {
    $g = [guid]::Empty
    return [guid]::TryParse($Deger, [ref]$g)
}

function Get-Ozet([string]$Metin, [int]$Uzunluk = 12) {
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { $bayt = $sha.ComputeHash($UTF8.GetBytes($Metin)) } finally { $sha.Dispose() }
    return ([BitConverter]::ToString($bayt) -replace '-', '').Substring(0, $Uzunluk)
}

function ConvertTo-Sozluk($Nesne) {
    $h = New-Object 'System.Collections.Generic.Dictionary[string,string]'
    if ($null -ne $Nesne) {
        foreach ($p in $Nesne.PSObject.Properties) { $h[$p.Name] = [string]$p.Value }
    }
    return , $h
}

# ---------------------------------------------------------------------
# VERİ NORMALLEŞTİRME
# ---------------------------------------------------------------------
function Get-TemizMetin([string]$Metin) {
    return ($Metin -replace '\s+', ' ').Trim()
}

function Get-NormAd([string]$Ad) {
    $t = (Get-TemizMetin $Ad).Normalize([System.Text.NormalizationForm]::FormC)
    return $TR.TextInfo.ToLower($t).Replace([string][char]0x0307, '')
}

# Uygulamadaki toTurkishTitleCase ile aynı biçim.
function Get-BaslikAd([string]$Ad) {
    $kucuk = Get-NormAd $Ad
    $sb = New-Object System.Text.StringBuilder
    $basta = $true
    foreach ($ch in $kucuk.ToCharArray()) {
        if ($basta) { [void]$sb.Append($TR.TextInfo.ToUpper($ch)) } else { [void]$sb.Append($ch) }
        $basta = ($ch -eq ' ' -or $ch -eq '-')
    }
    return $sb.ToString()
}

function Get-TelAnahtar([string]$Tel) {
    $d = $Tel -replace '[^0-9]', ''
    if ($d.Length -lt 10) { return '' }
    $son = $d.Substring($d.Length - 10)
    if ($son -match '^(\d)\1{9}$') { return '' }
    return $son
}

# TR cep numarası uygulamadaki gibi "05XX XXX XX XX"; diğerleri olduğu gibi kalır.
function Get-TelBicim([string]$Tel) {
    $d = $Tel -replace '[^0-9]', ''
    if ((Get-TelAnahtar $Tel) -eq '') { return '' }
    if ($d -match '^(?:0090|90|0)?(5\d{2})(\d{3})(\d{2})(\d{2})$') {
        return '0{0} {1} {2} {3}' -f $Matches[1], $Matches[2], $Matches[3], $Matches[4]
    }
    return (Get-TemizMetin $Tel)
}

function Get-TcNo([string]$Tc) {
    $d = $Tc -replace '[^0-9]', ''
    if ($d -match '^[1-9]\d{10}$') { return $d }
    return ''
}

function Get-Tarih([string]$Deger) {
    if ($Deger -match '^\s*(\d{4}-\d{2}-\d{2})') {
        $s = $Matches[1]
        $dt = [datetime]::MinValue
        if ([datetime]::TryParseExact($s, 'yyyy-MM-dd', [System.Globalization.CultureInfo]::InvariantCulture, 'None', [ref]$dt)) { return $s }
    }
    return ''
}

# Delphi'nin boş tarihi (1899-12-30), gelecek tarih ve kayıt gününe eşit varsayılan değer doğum tarihi değildir.
function Get-DogumTarihi([string]$Deger, [string]$KayitTarihi) {
    $t = Get-Tarih $Deger
    if ($t -eq '' -or $t -lt '1900-01-01' -or $t -gt (Get-Date -Format 'yyyy-MM-dd') -or $t -eq $KayitTarihi) { return '' }
    return $t
}

function Get-Saat([string]$Deger) {
    if ($Deger -match '^\s*(\d{1,2})[:.](\d{2})') {
        $s = [int]$Matches[1]; $d = [int]$Matches[2]
        if ($s -le 23 -and $d -le 59) { return '{0:00}:{1:00}' -f $s, $d }
    }
    return ''
}

function Get-BitisSaati([string]$Baslangic, [int]$Dakka) {
    if ($Baslangic -eq '' -or $Dakka -le 0) { return '' }
    $toplam = [int]$Baslangic.Substring(0, 2) * 60 + [int]$Baslangic.Substring(3, 2) + $Dakka
    if ($toplam -gt 1439) { $toplam = 1439 }
    return '{0:00}:{1:00}' -f [math]::Floor($toplam / 60), ($toplam % 60)
}

function Get-Dakika([string]$Saat) {
    $s = Get-Saat $Saat
    if ($s -eq '') { return -1 }
    return ([int]$s.Substring(0, 2) * 60) + [int]$s.Substring(3, 2)
}

function Test-Silindi([string]$Deger) {
    return ($Deger.Trim() -in @('True', '1'))
}

# Aynı telefonu paylaşan aile bireyleri birbirine bağlanmasın: ilk ad aynı olmalı
# ya da bir ad diğerinin içinde tam geçmeli ("Can Yılmaz" / "Ali Can Yılmaz").
function Test-AdUyumlu([string]$A, [string]$B) {
    $sade = {
        param($x)
        $n = (Get-NormAd $x).Replace([string][char]0x0131, 'i').Normalize([System.Text.NormalizationForm]::FormD)
        $n = $n -replace '\p{M}', '' -replace '[^a-z0-9 ]', ' '
        , @($n.Split([char[]]@(' '), [System.StringSplitOptions]::RemoveEmptyEntries))
    }
    $ta = & $sade $A; $tb = & $sade $B
    if ($ta.Count -eq 0 -or $tb.Count -eq 0) { return $false }
    if ($ta[0] -ceq $tb[0]) { return $true }
    if ($ta.Count -gt $tb.Count) { $ta, $tb = $tb, $ta }
    if ($ta.Count -lt 2) { return $false }
    foreach ($t in $ta) { if ($tb -cnotcontains $t) { return $false } }
    return $true
}

# ---------------------------------------------------------------------
# YAPILANDIRMA
# ---------------------------------------------------------------------
function Read-Config {
    $c = $null
    if (Test-Path -LiteralPath $ConfigPath) {
        try { $c = [System.IO.File]::ReadAllText((Resolve-Path -LiteralPath $ConfigPath).ProviderPath) | ConvertFrom-Json }
        catch { throw "Yapılandırma dosyası okunamadı (geçerli JSON değil): $ConfigPath" }
    } elseif (-not $DryRun) {
        throw "Yapılandırma dosyası bulunamadı: $ConfigPath (sync-config.example.json dosyasını kopyalayıp doldurun)"
    }

    $esleme = [ordered]@{}
    $ham = Get-Prop $c 'doktorEslestirme' $null
    if ($null -ne $ham) { foreach ($p in $ham.PSObject.Properties) { $esleme[$p.Name] = ([string]$p.Value).Trim() } }
    if ($esleme.Count -eq 0 -and $DryRun) { foreach ($k in $VARSAYILAN_DOKTORLAR) { $esleme[$k] = '' } }

    $cfg = @{
        Url        = (Get-Ayar $c 'supabaseUrl').TrimEnd('/')
        ServiceKey = Get-Ayar $c 'supabaseServiceRoleKey'
        AnonKey    = Get-Ayar $c 'supabaseAnonKey' (Get-Ayar $c 'anonKey')
        Email      = Get-Ayar $c 'supabaseEmail' (Get-Ayar $c 'email')
        Password   = [string](Get-Prop $c 'supabasePassword' (Get-Prop $c 'password' ''))
        KlinikId   = Get-Ayar $c 'klinikUserId'
        MysqlExe   = Get-Ayar $c 'mysqlExe' 'C:\Macro\DataBase\MySQL\bin\mysql.exe'
        MysqlHost  = Get-Ayar $c 'mysqlHost' 'localhost'
        MysqlPort  = Get-Ayar $c 'mysqlPort' '3306'
        MysqlUser  = Get-Ayar $c 'mysqlUser'
        MysqlPass  = [string](Get-Prop $c 'mysqlPassword' '')
        MysqlDb    = Get-Ayar $c 'mysqlDb' 'macrodental'
        Baslangic  = Get-Ayar $c 'baslangicTarihi' '2026-09-01'
        Esleme     = $esleme
        UpdateUrl  = Get-Ayar $c 'autoUpdateUrl'
        UpdateSha  = (Get-Ayar $c 'autoUpdateSha256').ToUpperInvariant()
    }
    if ($cfg.Url -and $cfg.Url -notmatch '^(https://|http://(localhost|127\.0\.0\.1)(:|$))') { throw 'supabaseUrl https ile başlamalıdır.' }
    $cfg.SupabaseVar = [bool]($cfg.Url -and ($cfg.ServiceKey -or ($cfg.AnonKey -and $cfg.Email -and $cfg.Password)))
    return $cfg
}

# ---------------------------------------------------------------------
# OTOMATİK GÜNCELLEME (günde en fazla bir kez; yeni sürüm sonraki çalışmada devreye girer)
# ---------------------------------------------------------------------
function Update-Script($Cfg) {
    if ($DryRun -or $SkipAutoUpdate -or -not $Cfg.UpdateUrl) { return }
    $simdi = [datetime]::UtcNow
    try {
        if (Test-Path -LiteralPath $UPDATE_STAMP_PATH) {
            $sonMetin = [System.IO.File]::ReadAllText($UPDATE_STAMP_PATH).Trim()
            $sonZaman = [datetime]::MinValue
            if ([datetime]::TryParse($sonMetin, [System.Globalization.CultureInfo]::InvariantCulture, [System.Globalization.DateTimeStyles]::RoundtripKind, [ref]$sonZaman)) {
                if (($simdi - $sonZaman.ToUniversalTime()).TotalMinutes -lt 15) { return }
            }
        }
        [System.IO.File]::WriteAllText($UPDATE_STAMP_PATH, $simdi.ToString('o'), $UTF8)
        if ($Cfg.UpdateUrl -notmatch '^(https://|http://(localhost|127\.0\.0\.1)[:/])') { throw 'autoUpdateUrl https olmalıdır' }

        $yanit = Invoke-WebRequest -Uri $Cfg.UpdateUrl -UseBasicParsing -TimeoutSec 30 -UserAgent "macrodental-sync/$SURUM"
        $bayt = $yanit.RawContentStream.ToArray()
        $metin = $UTF8.GetString($bayt)
        if ($metin -notmatch '^\uFEFF?# VERSION: (\d+\.\d+\.\d+)[ \t]*\r?\n') { throw 'uzak dosyanın ilk satırında sürüm yok' }
        $yeni = $Matches[1]
        if ([version]$yeni -le [version]$SURUM) { return }

        # Güncelleme yalnızca yapılandırmada sabitlenmiş SHA-256 ile eşleşirse uygulanır
        # (depoya yazabilen biri klinik bilgisayarında kod çalıştıramasın).
        if (-not $Cfg.UpdateSha) { throw "yeni sürüm ($yeni) var; uygulamak için sync-config.json içine autoUpdateSha256 yazın" }
        $sha = [System.Security.Cryptography.SHA256]::Create()
        try { $gercek = [BitConverter]::ToString($sha.ComputeHash($bayt)).Replace('-', '') } finally { $sha.Dispose() }
        if ($gercek -ne $Cfg.UpdateSha) { throw "uzak dosyanın SHA-256 değeri sabitlenen değerle eşleşmiyor ($gercek)" }

        if ($bayt[0] -ne 0xEF -or $bayt[1] -ne 0xBB -or $bayt[2] -ne 0xBF) { throw 'uzak dosya UTF-8 BOM içermiyor' }
        $hatalar = $null; $simge = $null
        [void][System.Management.Automation.Language.Parser]::ParseInput($metin.TrimStart([char]0xFEFF), [ref]$simge, [ref]$hatalar)
        if ($hatalar.Count -gt 0) { throw 'uzak dosyada sözdizimi hatası var' }

        $gecici = "$PSCommandPath.new"
        [System.IO.File]::WriteAllBytes($gecici, $bayt)
        [System.IO.File]::Replace($gecici, $PSCommandPath, "$PSCommandPath.$SURUM.bak")
        Write-SyncLog "Script güncellendi: $SURUM -> $yeni (yedek: $(Split-Path -Leaf $PSCommandPath).$SURUM.bak)"
    } catch {
        Write-SyncLog "Güncelleme kontrolü başarısız: $($_.Exception.Message)" 'UYARI'
    }
}

# ---------------------------------------------------------------------
# SUPABASE (PostgREST)
# ---------------------------------------------------------------------
$script:SbBaslik = $null
$script:SbUrl = ''

function Invoke-Http([string]$Yontem, [string]$Url, $Govde, [hashtable]$Baslik) {
    # Gizli anahtarlar tarayıcı User-Agent'ı ile reddedilir; PS 5.1 varsayılanı "Mozilla/..." ile başlar.
    $p = @{ Uri = $Url; Method = $Yontem; Headers = $Baslik; UseBasicParsing = $true; TimeoutSec = 60; UserAgent = "macrodental-sync/$SURUM" }
    if ($null -ne $Govde) {
        $p.Body = $UTF8.GetBytes((ConvertTo-Json -InputObject $Govde -Depth 8 -Compress))
        $p.ContentType = 'application/json; charset=utf-8'
    }
    try {
        $r = Invoke-WebRequest @p
    } catch {
        $yanit = $null
        if ($_.Exception -is [System.Net.WebException]) { $yanit = $_.Exception.Response }
        if ($null -eq $yanit) { throw "Supabase'e ulaşılamadı: $($_.Exception.Message)" }
        $kod = [int]$yanit.StatusCode
        $ayrinti = ''
        try {
            $akis = $yanit.GetResponseStream()
            if ($akis.CanSeek) { $akis.Position = 0 }
            $j = (New-Object System.IO.StreamReader($akis, $UTF8)).ReadToEnd() | ConvertFrom-Json
            # "details" alanı hasta adı içerebilir; günlüğe yalnızca kod ve mesaj geçer.
            $ayrinti = ('{0} {1}' -f (Get-Prop $j 'code'), (Get-Prop $j 'message' (Get-Prop $j 'error_code'))).Trim()
        } catch { }
        throw "Supabase HTTP ${kod}: $ayrinti"
    }
    $metin = $UTF8.GetString($r.RawContentStream.ToArray())
    if ($metin.Trim() -eq '') { return $null }
    $sonuc = ConvertFrom-Json -InputObject $metin
    return , $sonuc
}

function Connect-Supabase($Cfg) {
    $script:SbUrl = $Cfg.Url
    if ($Cfg.ServiceKey) {
        $script:SbBaslik = @{ apikey = $Cfg.ServiceKey }
        # Yeni tip (sb_secret_...) anahtarlar JWT değildir; yalnızca apikey başlığında gönderilir.
        if ($Cfg.ServiceKey.StartsWith('eyJ')) { $script:SbBaslik.Authorization = "Bearer $($Cfg.ServiceKey)" }
    } else {
        $oturum = Invoke-Http 'POST' "$($Cfg.Url)/auth/v1/token?grant_type=password" @{ email = $Cfg.Email; password = $Cfg.Password } @{ apikey = $Cfg.AnonKey }
        $script:SbBaslik = @{ apikey = $Cfg.AnonKey; Authorization = "Bearer $($oturum.access_token)" }
        if (-not $Cfg.KlinikId) { $Cfg.KlinikId = [string]$oturum.user.id }
    }
    # Servis anahtarı RLS'i aşar: klinik kimliği olmadan hiçbir sorgu yapılmaz.
    if (-not (Test-Guid $Cfg.KlinikId)) { throw 'klinikUserId tanımlı değil ya da geçerli bir UUID değil.' }
}

function Invoke-Sb([string]$Yontem, [string]$Yol, $Govde = $null, [string]$Prefer = '') {
    if ($DryRun -and $Yontem -ne 'GET') { throw 'Dry-run modunda Supabase yazması engellendi.' }
    $b = $script:SbBaslik.Clone()
    if ($Prefer) { $b.Prefer = $Prefer }
    $r = Invoke-Http $Yontem "$($script:SbUrl)/rest/v1/$Yol" $Govde $b
    return , $r
}

function Get-SbSatirlar([string]$Yol) {
    $hepsi = New-Object System.Collections.Generic.List[object]
    while ($true) {
        $sayfa = Invoke-Sb 'GET' "$Yol&order=id&limit=1000&offset=$($hepsi.Count)"
        $adet = 0
        foreach ($s in $sayfa) { if ($null -ne $s) { $hepsi.Add($s); $adet++ } }
        if ($adet -eq 0) { break }
    }
    return , $hepsi
}

# ---------------------------------------------------------------------
# KAYNAK: CANLI MYSQL (yalnızca SELECT)
# ---------------------------------------------------------------------
$KAYNAK_KOLONLARI = @{
    karthasta  = @('HASTA_ID', 'ADI', 'SOYADI', 'UNVANI', 'CEPTELEFONU', 'TCNO', 'DOGUMTARIHI', 'KAYITTARIHI', 'SILINDI')
    randevu    = @('ROWNO', 'KAYNAKID', 'HASTAID', 'ADISOYADI', 'TARIH', 'SAATSTART', 'DAKKA', 'KONU', 'ACIKLAMA', 'SILINDI')
    kartdoktor = @('CARI_ID', 'UNVANI')
}
$TARIH_KOLONLARI = @('DOGUMTARIHI', 'KAYITTARIHI', 'TARIH')

function Invoke-MysqlSorgu($Cfg, [string]$Sql) {
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $Cfg.MysqlExe
    $psi.Arguments = '--default-character-set=utf8 --batch --raw --skip-column-names --connect_timeout=5 ' +
    ('--host="{0}" --port={1} --user="{2}" --database="{3}" --execute="{4}"' -f $Cfg.MysqlHost, $Cfg.MysqlPort, $Cfg.MysqlUser, $Cfg.MysqlDb, $Sql)
    # Şifre komut satırında görünmesin diye ortam değişkeniyle verilir.
    $psi.EnvironmentVariables['MYSQL_PWD'] = $Cfg.MysqlPass
    $psi.UseShellExecute = $false
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.StandardOutputEncoding = $UTF8
    $surec = [System.Diagnostics.Process]::Start($psi)
    try {
        $cikti = $surec.StandardOutput.ReadToEndAsync()
        $hata = $surec.StandardError.ReadToEndAsync()
        if (-not $surec.WaitForExit(60000)) { $surec.Kill(); throw 'mysql.exe zaman aşımına uğradı' }
        $surec.WaitForExit()
        if ($surec.ExitCode -ne 0) {
            $kod = if ($hata.Result -match 'ERROR \d+') { $Matches[0] } else { "çıkış kodu $($surec.ExitCode)" }
            throw "mysql.exe hatası ($kod)"
        }
        return $cikti.Result
    } finally { $surec.Dispose() }
}

function Get-MysqlMetin($Cfg, [string]$Tablo, [string]$Kosul) {
    $alanlar = foreach ($k in $KAYNAK_KOLONLARI[$Tablo]) {
        if ($TARIH_KOLONLARI -contains $k) { "IFNULL(DATE_FORMAT($k,'%Y-%m-%d'),'')" }
        else { "REPLACE(REPLACE(REPLACE(IFNULL($k,''),'\t',' '),'\n',' '),'\r',' ')" }
    }
    return Invoke-MysqlSorgu $Cfg "SELECT $($alanlar -join ',') FROM $Tablo$Kosul"
}

function ConvertFrom-MysqlMetin([string]$Tablo, [string]$Metin) {
    $kolonlar = $KAYNAK_KOLONLARI[$Tablo]
    $satirlar = New-Object System.Collections.Generic.List[object]
    foreach ($satir in $Metin.Split([char]10)) {
        $s = $satir.TrimEnd([char]13)
        if ($s -eq '') { continue }
        $d = $s.Split([char]9)
        if ($d.Count -ne $kolonlar.Count) { throw "mysql çıktısı beklenen biçimde değil ($Tablo)" }
        $h = @{}
        for ($i = 0; $i -lt $d.Count; $i++) { $h[$kolonlar[$i]] = $d[$i] }
        $satirlar.Add($h)
    }
    return , $satirlar
}

# ---------------------------------------------------------------------
# KAYNAK: SQL YEDEĞİ (INSERT INTO `tablo` (kolonlar) VALUES (...),(...);)
# ---------------------------------------------------------------------
function Get-SonYedek {
    if (-not (Test-Path -LiteralPath $BackupDir)) { throw "Yedek klasörü bulunamadı: $BackupDir" }
    # Yazılmakta olan yedek atlanır.
    $sinir = (Get-Date).AddMinutes(-2)
    $f = Get-ChildItem -LiteralPath $BackupDir -Filter 'Backup-*.sql' -File |
        Where-Object { $_.Length -gt 0 -and $_.LastWriteTime -lt $sinir } |
        Sort-Object LastWriteTime, Name -Descending | Select-Object -First 1
    if ($null -eq $f) { throw "Kullanılabilir yedek bulunamadı: $BackupDir\Backup-*.sql" }
    return $f
}

# Yedeğin kapsadığı an: dosya adındaki başlangıç saati (yoksa yazılma zamanı).
function Get-YedekZamani($Dosya) {
    $dt = [datetime]::MinValue
    if ($Dosya.Name -match '(\d{4}-\d{2}-\d{2}-\d{2}-\d{2})' -and
        [datetime]::TryParseExact($Matches[1], 'yyyy-MM-dd-HH-mm', [System.Globalization.CultureInfo]::InvariantCulture, 'None', [ref]$dt) -and
        $dt -le $Dosya.LastWriteTime) { return $dt.ToUniversalTime() }
    return $Dosya.LastWriteTimeUtc.AddMinutes(-5)
}

function ConvertFrom-SqlDeger([string]$Ham) {
    if ($Ham.Length -ge 2 -and $Ham[0] -eq "'") {
        $s = $Ham.Substring(1, $Ham.Length - 2)
        if ($s.IndexOf('\') -lt 0 -and $s.IndexOf("''") -lt 0) { return $s }
        return [regex]::Replace($s, "\\(.)|''", {
                param($m)
                if ($m.Value -eq "''") { return "'" }
                switch -CaseSensitive ($m.Groups[1].Value) {
                    'n' { return "`n" } 'r' { return "`r" } 't' { return "`t" } '0' { return '' } 'Z' { return '' }
                    default { return $_ }
                }
            }, 'Singleline')
    }
    if ($Ham -eq 'NULL') { return '' }
    return $Ham
}

function ConvertFrom-Yedek([string]$Metin, [string]$Tablo) {
    $secenek = [System.Text.RegularExpressions.RegexOptions]'CultureInvariant, IgnoreCase, Multiline'
    $baslikRe = New-Object regex (('^[ \t]*(?:INSERT|REPLACE)\s+(?:IGNORE\s+)?(?:INTO\s+)?(?:`?\w+`?\.)?`?' + $Tablo + '`?\s*\(([^)]*)\)\s*VALUES\s*'), $secenek)
    $deger = "(?<v>'(?>[^'\\]+|\\.|'')*'|[^\s,()']+)"
    $satirRe = New-Object regex (('\G\s*\(\s*' + $deger + '(?:\s*,\s*' + $deger + ')*\s*\)\s*(?<son>[,;])'), [System.Text.RegularExpressions.RegexOptions]'CultureInvariant, Singleline')

    $satirlar = New-Object System.Collections.Generic.List[object]
    $konum = 0; $bulundu = $false
    while ($true) {
        $b = $baslikRe.Match($Metin, $konum)
        if (-not $b.Success) { break }
        $bulundu = $true
        $kolonlar = @($b.Groups[1].Value.Split(',') | ForEach-Object { $_.Trim().Trim('`').ToUpperInvariant() })
        $sira = @{}
        foreach ($k in $KAYNAK_KOLONLARI[$Tablo]) {
            $i = [Array]::IndexOf($kolonlar, $k)
            if ($i -lt 0) { throw "Yedekte beklenen kolon yok: $Tablo.$k" }
            $sira[$k] = $i
        }
        $konum = $b.Index + $b.Length
        while ($true) {
            $m = $satirRe.Match($Metin, $konum)
            if (-not $m.Success) { throw "Yedek dosyası eksik ya da beklenmeyen biçimde ($Tablo, satır $($satirlar.Count + 1))" }
            $v = $m.Groups['v'].Captures
            if ($v.Count -ne $kolonlar.Count) { throw "Yedekte kolon sayısı tutmuyor ($Tablo, satır $($satirlar.Count + 1))" }
            $h = @{}
            foreach ($k in $sira.Keys) { $h[$k] = ConvertFrom-SqlDeger $v[$sira[$k]].Value }
            $satirlar.Add($h)
            $konum = $m.Index + $m.Length
            if ($m.Groups['son'].Value -eq ';') { break }
        }
    }
    if (-not $bulundu) { throw "Yedekte $Tablo verisi bulunamadı (dosya eksik olabilir)" }
    return , $satirlar
}

# Kaynağı seçer. Imza: kaynak ve kurallar değişmediyse çalışma erken biter.
function Open-Kaynak($Cfg, [string]$KuralImza) {
    if ($SourceMode -ne 'backup') {
        try {
            if (-not $Cfg.MysqlUser -or -not $Cfg.MysqlPass) { throw 'mysqlUser / mysqlPassword tanımlı değil' }
            if (-not (Test-Path -LiteralPath $Cfg.MysqlExe)) { throw "mysql.exe bulunamadı: $($Cfg.MysqlExe)" }
            $zaman = [datetime]::UtcNow
            $metin = @{
                randevu    = Get-MysqlMetin $Cfg 'randevu' " WHERE TARIH >= '$($Cfg.Baslangic)' ORDER BY ROWNO"
                karthasta  = Get-MysqlMetin $Cfg 'karthasta' " WHERE KAYITTARIHI >= '$($Cfg.Baslangic)' ORDER BY HASTA_ID"
                kartdoktor = Get-MysqlMetin $Cfg 'kartdoktor' ' ORDER BY CARI_ID'
            }
            return @{
                Mod = 'mysql'; Ad = 'canlı MySQL'; Zaman = $zaman; Metin = $metin; Dosya = $null
                Imza = Get-Ozet ($KuralImza + '|' + $metin.randevu + '|' + $metin.karthasta) 40
            }
        } catch {
            if ($SourceMode -eq 'mysql') { throw }
            if ($Cfg.MysqlUser) { Write-SyncLog "Canlı MySQL kullanılamadı, yedeğe geçiliyor: $($_.Exception.Message)" 'UYARI' }
        }
    }
    $f = Get-SonYedek
    return @{
        Mod = 'yedek'; Ad = $f.Name; Zaman = Get-YedekZamani $f; Metin = $null; Dosya = $f
        Imza = Get-Ozet "$KuralImza|$($f.Name)|$($f.Length)|$($f.LastWriteTimeUtc.Ticks)" 40
    }
}

function Read-Kaynak($Cfg, $Kaynak) {
    $tablo = @{}
    if ($Kaynak.Mod -eq 'mysql') {
        foreach ($t in $KAYNAK_KOLONLARI.Keys) { $tablo[$t] = ConvertFrom-MysqlMetin $t $Kaynak.Metin[$t] }
    } else {
        $fs = New-Object System.IO.FileStream($Kaynak.Dosya.FullName, [System.IO.FileMode]::Open, [System.IO.FileAccess]::Read, [System.IO.FileShare]'ReadWrite, Delete')
        try { $metin = (New-Object System.IO.StreamReader($fs, $UTF8)).ReadToEnd() } finally { $fs.Dispose() }
        foreach ($t in $KAYNAK_KOLONLARI.Keys) { $tablo[$t] = ConvertFrom-Yedek $metin $t }
    }

    $v = @{
        Hastalar      = New-Object System.Collections.Generic.List[object]
        Randevular    = New-Object System.Collections.Generic.List[object]
        # Doktor süzgecinden önceki tüm kimlikler: "kaynaktan silinmiş" kararı buna göre verilir.
        RandevuIdleri = New-Object 'System.Collections.Generic.HashSet[string]'
        DoktorAdlari  = @{}
    }
    foreach ($d in $tablo.kartdoktor) { $v.DoktorAdlari["DOK-$($d.CARI_ID)"] = Get-TemizMetin $d.UNVANI }

    foreach ($h in $tablo.karthasta) {
        $kayit = Get-Tarih $h.KAYITTARIHI
        if ($kayit -eq '' -or $kayit -lt $Cfg.Baslangic -or (Test-Silindi $h.SILINDI) -or $h.HASTA_ID -eq '') { continue }
        $ad = Get-TemizMetin "$($h.ADI) $($h.SOYADI)"
        if ($ad -eq '') { $ad = Get-TemizMetin $h.UNVANI }
        if ($ad -eq '') { continue }
        $v.Hastalar.Add(@{
                Id = $h.HASTA_ID; Ad = Get-BaslikAd $ad; Norm = Get-NormAd $ad
                Tel = Get-TelBicim $h.CEPTELEFONU; TelKey = Get-TelAnahtar $h.CEPTELEFONU
                Tc = Get-TcNo $h.TCNO; Dogum = Get-DogumTarihi $h.DOGUMTARIHI $kayit
            })
    }
    foreach ($r in $tablo.randevu) {
        $tarih = Get-Tarih $r.TARIH
        if ($tarih -eq '' -or $tarih -lt $Cfg.Baslangic -or $r.ROWNO -eq '') { continue }
        [void]$v.RandevuIdleri.Add($r.ROWNO)
        if (-not $Cfg.Esleme.Contains($r.KAYNAKID)) { continue }
        $dk = 0; [void][int]::TryParse($r.DAKKA, [ref]$dk)
        $bas = Get-Saat $r.SAATSTART
        $v.Randevular.Add(@{
                Id = $r.ROWNO; Kaynak = $r.KAYNAKID; HastaId = $r.HASTAID.Trim(); Ad = Get-TemizMetin $r.ADISOYADI
                Tarih = $tarih; Bas = $bas; Bit = Get-BitisSaati $bas $dk; Dakka = $dk
                Konu = Get-TemizMetin $r.KONU; Aciklama = Get-TemizMetin $r.ACIKLAMA; Silindi = Test-Silindi $r.SILINDI
            })
    }
    return $v
}

# ---------------------------------------------------------------------
# PLAN: kaynak + Supabase + yerel durum -> yapılacak yazmalar (burada hiçbir şey yazılmaz)
# ---------------------------------------------------------------------
function New-HastaPlani($Veri, $Mevcutlar, $Durum, [string]$KlinikId) {
    $plan = @{
        Ekle = New-Object System.Collections.Generic.List[object]; Guncelle = New-Object System.Collections.Generic.List[object]
        Durum = @{}; ById = @{}; ByAd = @{}
        Say = [ordered]@{ toplam = $Veri.Hastalar.Count; eslesen = 0; yeni = 0; tamamlanan = 0; ayniTelefonFarkliAd = 0; mukerrerKart = 0; uygulamadaSilinmis = 0 }
    }
    $byTel = @{}
    $indeksle = {
        param($kayit)
        if ($kayit.Mid) { $plan.ById[$kayit.Mid] = $kayit }
        if (-not $plan.ByAd.ContainsKey($kayit.Norm)) { $plan.ByAd[$kayit.Norm] = $kayit }
        if ($kayit.TelKey) {
            if (-not $byTel.ContainsKey($kayit.TelKey)) { $byTel[$kayit.TelKey] = New-Object System.Collections.Generic.List[object] }
            $byTel[$kayit.TelKey].Add($kayit)
        }
    }
    foreach ($m in $Mevcutlar) {
        & $indeksle @{
            Id = [string]$m.id; Ad = [string]$m.hasta_adi; Norm = Get-NormAd $m.hasta_adi; Mid = [string](Get-Prop $m 'macrodental_id')
            TelKey = Get-TelAnahtar $m.telefon; Tel = [string]$m.telefon; Tc = [string]$m.tc_no; Dogum = [string]$m.dogum_tarihi
        }
    }

    foreach ($h in $Veri.Hastalar) {
        $hedef = $plan.ById[$h.Id]
        if ($null -eq $hedef -and $h.TelKey -and $byTel.ContainsKey($h.TelKey)) {
            $adaylar = @($byTel[$h.TelKey] | Where-Object { $_.Norm -ceq $h.Norm })
            if ($adaylar.Count -eq 0) { $adaylar = @($byTel[$h.TelKey] | Where-Object { Test-AdUyumlu $_.Ad $h.Ad }) }
            if ($adaylar.Count -gt 0) { $hedef = $adaylar[0] } else { $plan.Say.ayniTelefonFarkliAd++ }
        }
        if ($null -eq $hedef) { $hedef = $plan.ByAd[$h.Norm] }

        if ($null -eq $hedef) {
            if ($Durum.Hastalar.ContainsKey($h.Id)) { $plan.Say.uygulamadaSilinmis++; continue }
            $satir = [ordered]@{ user_id = $KlinikId; hasta_adi = $h.Ad; telefon = $h.Tel; tc_no = $h.Tc; dogum_tarihi = $h.Dogum; macrodental_id = $h.Id }
            $plan.Ekle.Add(@{ Satir = $satir; Anahtar = $h.Id; Durum = '1' })
            & $indeksle @{ Id = ''; Ad = $h.Ad; Norm = $h.Norm; Mid = $h.Id; TelKey = $h.TelKey; Tel = $h.Tel; Tc = $h.Tc; Dogum = $h.Dogum }
            $plan.Say.yeni++
            continue
        }

        $plan.Say.eslesen++
        # Kaynakta aynı kişinin ikinci kartı: ilk kartın bağı korunur.
        if ($hedef.Mid -and $hedef.Mid -cne $h.Id) {
            $plan.Say.mukerrerKart++
            $plan.ById[$h.Id] = $hedef
            continue
        }
        $yama = [ordered]@{}
        if (-not $hedef.Mid) { $yama.macrodental_id = $h.Id }
        if (-not $hedef.Tel.Trim() -and $h.Tel) { $yama.telefon = $h.Tel }
        if (-not $hedef.Tc.Trim() -and $h.Tc) { $yama.tc_no = $h.Tc }
        if (-not $hedef.Dogum.Trim() -and $h.Dogum) { $yama.dogum_tarihi = $h.Dogum }
        $hedef.Mid = $h.Id
        $plan.ById[$h.Id] = $hedef
        if ($yama.Count -gt 0) {
            # Süzgeç: alan bu arada doldurulduysa satır eşleşmez, üzerine yazılmaz.
            $suzgec = (@($yama.Keys) | ForEach-Object { "&$_=eq." }) -join ''
            $plan.Guncelle.Add(@{ Id = $hedef.Id; Yama = $yama; Suzgec = $suzgec; Anahtar = $h.Id; Durum = '1' })
            $plan.Say.tamamlanan++
        } else {
            $plan.Durum[$h.Id] = '1'
        }
    }
    return $plan
}

function New-RandevuPlani($Cfg, $Veri, $Mevcutlar, $HastaPlani, $Durum) {
    $plan = @{
        Ekle = New-Object System.Collections.Generic.List[object]; Guncelle = New-Object System.Collections.Generic.List[object]
        Durum = @{}; Ornek = New-Object System.Collections.Generic.List[object]
        Say = [ordered]@{ toplam = 0; yeni = 0; elleGirilenleBaglanan = 0; elleCakisanAtlanan = 0; guncellenen = 0; iptalEdilen = 0; degismeyen = 0; korunan = 0; uygulamadaSilinmis = 0; gecersizSaat = 0 }
        Doktor = [ordered]@{}; Uyari = New-Object System.Collections.Generic.List[string]
    }
    foreach ($k in $Cfg.Esleme.Keys) { $plan.Doktor[$k] = 0 }
    $planlandiSuzgeci = '&durum=eq.' + [uri]::EscapeDataString('Planlandı')

    $byMid = @{}; $bagsiz = @{}; $elleGunDoktor = @{}
    foreach ($m in $Mevcutlar) {
        $mid = [string](Get-Prop $m 'macrodental_id')
        $elleMi = (-not ([string]$m.not_text).Contains($ETIKET)) -and ($m.durum -cne 'İptal')
        if ($elleMi) {
            $gd = '{0}|{1}' -f $m.tarih, [string]$m.doktor_id
            if (-not $elleGunDoktor.ContainsKey($gd)) { $elleGunDoktor[$gd] = New-Object System.Collections.Generic.List[object] }
            $eBas = Get-Dakika ([string]$m.baslangic_saati)
            $eBit = Get-Dakika ([string]$m.bitis_saati)
            if ($eBas -ge 0 -and $eBit -le $eBas) { $eBit = $eBas + 30 }
            $elleGunDoktor[$gd].Add(@{ Row = $m; NormHasta = (Get-NormAd ([string]$m.hasta)); BasMin = $eBas; BitMin = $eBit })
        }
        if ($mid) { $byMid[$mid] = $m; continue }
        $a = '{0}|{1}|{2}|{3}' -f $m.tarih, (Get-Saat $m.baslangic_saati), $m.doktor_id, (Get-NormAd $m.hasta)
        if (-not $bagsiz.ContainsKey($a)) { $bagsiz[$a] = $m }
    }

    foreach ($r in $Veri.Randevular) {
        if ($r.Ad -eq '') { continue }
        $m = $byMid[$r.Id]
        if ($r.Silindi) {
            if ($null -ne $m -and $m.durum -ceq 'Planlandı' -and $Durum.Randevular[$r.Id] -cne 'silindi') {
                $plan.Guncelle.Add(@{ Id = $m.id; Yama = @{ durum = 'İptal' }; Suzgec = $planlandiSuzgeci; Anahtar = $r.Id; Durum = 'silindi' })
                $plan.Say.iptalEdilen++
            }
            continue
        }
        $plan.Say.toplam++
        $plan.Doktor[$r.Kaynak]++
        $plan.Ornek.Add($r)
        if ($r.Bas -eq '') { $plan.Say.gecersizSaat++; continue }

        # Randevular hastaya adıyla bağlıdır: önce hasta kartındaki yazım kullanılır.
        $kart = $null
        if ($r.HastaId) { $kart = $HastaPlani.ById[$r.HastaId] }
        if ($null -eq $kart) { $kart = $HastaPlani.ByAd[(Get-NormAd $r.Ad)] }
        $hasta = if ($null -ne $kart) { $kart.Ad } else { Get-BaslikAd $r.Ad }
        $doktorId = [string]$Cfg.Esleme[$r.Kaynak]
        $islem = if ($r.Konu) { $r.Konu } elseif ($r.Aciklama) { $r.Aciklama } else { 'Randevu' }
        $not = "$($r.Aciklama) $ETIKET".Trim()
        $yeniOzet = @((Get-Ozet "$($r.Tarih)|$($r.Bas)|$($r.Bit)|$doktorId"), (Get-Ozet "$($r.HastaId)|$($r.Ad)"), (Get-Ozet $islem), (Get-Ozet $not))
        $durumDegeri = $yeniOzet -join ':'

        if ($null -eq $m) {
            # Aynı randevu Klinik-Takip'te elle de girilmişse ikinci kez açılmaz, yalnızca bağlanır.
            $aday = $null
            foreach ($ad in @($hasta, $r.Ad)) {
                $a = '{0}|{1}|{2}|{3}' -f $r.Tarih, $r.Bas, $doktorId, (Get-NormAd $ad)
                if ($null -eq $aday -and $bagsiz.ContainsKey($a)) { $aday = $bagsiz[$a]; $bagsiz.Remove($a) }
            }
            if ($null -ne $aday) {
                $plan.Guncelle.Add(@{ Id = $aday.id; Yama = @{ macrodental_id = $r.Id }; Suzgec = '&macrodental_id=eq.'; Anahtar = $r.Id; Durum = $durumDegeri })
                $plan.Say.elleGirilenleBaglanan++
                continue
            }

            # Elle girilen randevular önceliklidir: aynı gün + aynı doktorda aynı hasta (farklı saat olsa bile)
            # veya saat aralığı çakışan elle girilmiş bir randevu varsa MacroDental kaydı eklenmez.
            $gd = '{0}|{1}' -f $r.Tarih, $doktorId
            if ($elleGunDoktor.ContainsKey($gd)) {
                $normSet = @((Get-NormAd $hasta), (Get-NormAd $r.Ad))
                $mBas = Get-Dakika $r.Bas
                $mBit = Get-Dakika $r.Bit
                if ($mBas -ge 0 -and $mBit -le $mBas) { $mBit = $mBas + 30 }
                $ayniHastaElle = $null
                $saatCakisanElle = $false
                foreach ($e in $elleGunDoktor[$gd]) {
                    if ($normSet -contains $e.NormHasta) {
                        $ayniHastaElle = $e.Row
                        break
                    }
                    if ($mBas -ge 0 -and $e.BasMin -ge 0 -and $mBas -lt $e.BitMin -and $e.BasMin -lt $mBit) {
                        $saatCakisanElle = $true
                    }
                }
                if ($null -ne $ayniHastaElle) {
                    $eMid = [string](Get-Prop $ayniHastaElle 'macrodental_id')
                    if (-not $eMid) {
                        $plan.Guncelle.Add(@{ Id = $ayniHastaElle.id; Yama = @{ macrodental_id = $r.Id }; Suzgec = '&macrodental_id=eq.'; Anahtar = $r.Id; Durum = $durumDegeri })
                        $plan.Say.elleGirilenleBaglanan++
                    } else {
                        $plan.Say.elleCakisanAtlanan++
                    }
                    continue
                }
                if ($saatCakisanElle) {
                    $plan.Say.elleCakisanAtlanan++
                    continue
                }
            }

            if ($Durum.Randevular.ContainsKey($r.Id)) {
                $plan.Say.uygulamadaSilinmis++
            } else {
                $satir = [ordered]@{
                    user_id = $Cfg.KlinikId; tarih = $r.Tarih; baslangic_saati = $r.Bas; bitis_saati = $r.Bit; hasta = $hasta
                    doktor_id = $doktorId; dis_no = ''; islem = $islem; durum = 'Planlandı'; not_text = $not; macrodental_id = $r.Id
                }
                $plan.Ekle.Add(@{ Satir = $satir; Anahtar = $r.Id; Durum = $durumDegeri })
                $plan.Say.yeni++
            }
            continue
        }

        # Durumu değişmiş ya da elle girilmiş (etiketsiz) randevunun içeriğine dokunulmaz.
        if ($m.durum -cne 'Planlandı' -or -not ([string]$m.not_text).Contains($ETIKET)) {
            $plan.Say.korunan++
            $plan.Durum[$r.Id] = $durumDegeri
            continue
        }
        $eski = @('', '', '', '')
        if ($Durum.Randevular.ContainsKey($r.Id)) {
            $p = $Durum.Randevular[$r.Id].Split(':')
            if ($p.Count -eq 4) { $eski = $p }
        }
        $yama = [ordered]@{}
        $suzgec = $planlandiSuzgeci
        if ($eski[0] -cne $yeniOzet[0]) {
            if ($m.tarih -cne $r.Tarih) { $yama.tarih = $r.Tarih }
            if ($m.baslangic_saati -cne $r.Bas) { $yama.baslangic_saati = $r.Bas }
            if ($m.bitis_saati -cne $r.Bit) { $yama.bitis_saati = $r.Bit }
            if ([string]$m.doktor_id -ne $doktorId) { $yama.doktor_id = $doktorId }
        }
        if ($eski[1] -cne $yeniOzet[1] -and (Get-NormAd $m.hasta) -cne (Get-NormAd $hasta)) { $yama.hasta = $hasta }
        # Diş no girilmişse işlem adı da Klinik-Takip'te netleştirilmiştir.
        if ($eski[2] -cne $yeniOzet[2] -and -not ([string]$m.dis_no).Trim() -and $m.islem -cne $islem) {
            $yama.islem = $islem
            $suzgec += '&dis_no=eq.'
        }
        if ($eski[3] -cne $yeniOzet[3] -and ([string]$m.not_text).Trim().EndsWith($ETIKET) -and $m.not_text -cne $not) { $yama.not_text = $not }

        if ($yama.Count -gt 0) {
            $plan.Guncelle.Add(@{ Id = $m.id; Yama = $yama; Suzgec = $suzgec; Anahtar = $r.Id; Durum = $durumDegeri })
            $plan.Say.guncellenen++
        } else {
            $plan.Durum[$r.Id] = $durumDegeri
            $plan.Say.degismeyen++
        }
    }

    # MacroDental randevuyu SILINDI işaretlemek yerine satırı tamamen kaldırabiliyor.
    $doktorlar = @($Cfg.Esleme.Values)
    $bagli = @($byMid.Values | Where-Object { $_.tarih -ge $Cfg.Baslangic })
    $kayip = @($bagli | Where-Object {
            $_.durum -ceq 'Planlandı' -and $doktorlar -contains [string]$_.doktor_id -and
            -not $Veri.RandevuIdleri.Contains([string]$_.macrodental_id) -and $Durum.Randevular[[string]$_.macrodental_id] -cne 'silindi'
        })
    if ($kayip.Count -gt 10 -and $kayip.Count -gt $bagli.Count * 0.25) {
        $plan.Uyari.Add("$($kayip.Count) bağlı randevu kaynakta bulunamadı; sayı olağandışı yüksek olduğu için hiçbiri iptal edilmedi.")
    } else {
        foreach ($m in $kayip) {
            $plan.Guncelle.Add(@{ Id = $m.id; Yama = @{ durum = 'İptal' }; Suzgec = $planlandiSuzgeci; Anahtar = [string]$m.macrodental_id; Durum = 'silindi' })
            $plan.Say.iptalEdilen++
        }
    }
    return $plan
}

function New-VardiyaPlani($Cfg, $Veri, $Mevcutlar, $Durum) {
    $plan = @{
        Ekle = New-Object System.Collections.Generic.List[object]; Guncelle = New-Object System.Collections.Generic.List[object]
        Durum = @{}; Ornek = New-Object System.Collections.Generic.List[object]
        Tip = [ordered]@{ 'Sabahçı' = 0; 'Akşamcı' = 0; 'İzinli' = 0 }
        Say = [ordered]@{ toplam = 0; yeni = 0; guncellenen = 0; degismeyen = 0; elleGirilenKorunan = 0; uygulamadaSilinmis = 0; belirsizGun = 0; kisaBlok = 0; kutusuKalkmis = 0 }
    }
    $gunler = [ordered]@{}
    foreach ($r in $Veri.Randevular) {
        if ($r.Ad -ne '' -or $r.Silindi) { continue }
        if ($r.Dakka -lt $VARDIYA_MIN_DAKKA) { $plan.Say.kisaBlok++; continue }
        $tip = ''
        if ($r.Dakka -ge 600) { $tip = 'İzinli' }
        elseif ($r.Bas -ne '' -and [string]::CompareOrdinal($r.Bas, '17:00') -ge 0) { $tip = 'Sabahçı' }
        elseif ($r.Bas -ne '' -and [string]::CompareOrdinal($r.Bas, '11:00') -le 0) { $tip = 'Akşamcı' }
        $a = "$($r.Tarih)|$($r.Kaynak)"
        if (-not $gunler.Contains($a)) { $gunler[$a] = @{ Tarih = $r.Tarih; Kaynak = $r.Kaynak; Tipler = @() } }
        if ($gunler[$a].Tipler -cnotcontains $tip) { $gunler[$a].Tipler += $tip }
    }

    $mevcut = @{}
    foreach ($m in $Mevcutlar) { $mevcut["$($m.tarih)|$($m.doktor_key)"] = $m }

    $kutulu = @{}
    foreach ($g in $gunler.Values) {
        $doktorId = [string]$Cfg.Esleme[$g.Kaynak]
        $a = "$($g.Tarih)|$doktorId"
        $kutulu[$a] = $true
        # Aynı günde hem sabah hem akşam kutusu varsa vardiya tipi çıkarılamaz.
        $tip = if ($g.Tipler -ccontains 'İzinli') { 'İzinli' } elseif ($g.Tipler.Count -eq 1) { $g.Tipler[0] } else { '' }
        if ($tip -eq '') { $plan.Say.belirsizGun++; continue }
        $plan.Say.toplam++
        $plan.Tip[$tip]++
        $plan.Ornek.Add(@{ Tarih = $g.Tarih; Kaynak = $g.Kaynak; Tip = $tip })

        $m = $mevcut[$a]
        $onceki = if ($Durum.Vardiyalar.ContainsKey($a)) { $Durum.Vardiyalar[$a] } else { '' }
        if ($null -eq $m) {
            if ($onceki -ceq $tip) { $plan.Say.uygulamadaSilinmis++; continue }
            $satir = [ordered]@{ user_id = $Cfg.KlinikId; tarih = $g.Tarih; doktor_id = $doktorId; doktor_key = $doktorId; vardiya_tipi = $tip; not_text = $ETIKET }
            $plan.Ekle.Add(@{ Satir = $satir; Anahtar = $a; Durum = $tip })
            $plan.Say.yeni++
        } elseif (-not ([string]$m.not_text).Contains($ETIKET)) {
            $plan.Say.elleGirilenKorunan++
        } elseif ($m.vardiya_tipi -ceq $tip) {
            $plan.Durum[$a] = $tip
            $plan.Say.degismeyen++
        } else {
            $suzgec = '&not_text=like.' + [uri]::EscapeDataString("*$ETIKET*")
            $plan.Guncelle.Add(@{ Id = $m.id; Yama = @{ vardiya_tipi = $tip }; Suzgec = $suzgec; Anahtar = $a; Durum = $tip })
            $plan.Say.guncellenen++
        }
    }
    foreach ($a in $mevcut.Keys) {
        if (([string]$mevcut[$a].not_text).Contains($ETIKET) -and -not $kutulu.ContainsKey($a)) { $plan.Say.kutusuKalkmis++ }
    }
    return $plan
}

# ---------------------------------------------------------------------
# UYGULAMA
# ---------------------------------------------------------------------
# Yalnızca satıra özgü hatalarda devam edilir; yetki ve bağlantı hataları çalışmayı durdurur.
$SATIR_HATASI = 'HTTP (400|409|422)'

function Invoke-Plan([string]$Tablo, $Plan, $DurumSozlugu, [string]$KlinikId) {
    $hata = 0
    foreach ($a in $Plan.Durum.Keys) { $DurumSozlugu[$a] = $Plan.Durum[$a] }

    for ($i = 0; $i -lt $Plan.Ekle.Count; $i += 100) {
        $parca = @($Plan.Ekle.GetRange($i, [math]::Min(100, $Plan.Ekle.Count - $i)))
        try {
            [void](Invoke-Sb 'POST' $Tablo @($parca | ForEach-Object { $_.Satir }) 'return=minimal')
            foreach ($p in $parca) { $DurumSozlugu[$p.Anahtar] = $p.Durum }
        } catch {
            # Tek hatalı satır yüzünden parçanın tamamı kaybolmasın.
            if ($_.Exception.Message -notmatch $SATIR_HATASI) { throw }
            foreach ($p in $parca) {
                try {
                    [void](Invoke-Sb 'POST' $Tablo @($p.Satir) 'return=minimal')
                    $DurumSozlugu[$p.Anahtar] = $p.Durum
                } catch {
                    if ($_.Exception.Message -notmatch $SATIR_HATASI) { throw }
                    $hata++
                    $Plan.Say.yeni--
                    Write-SyncLog "$Tablo eklenemedi (kaynak: $($p.Anahtar)): $($_.Exception.Message)" 'HATA'
                }
            }
        }
    }
    foreach ($g in $Plan.Guncelle) {
        try {
            $r = Invoke-Sb 'PATCH' "${Tablo}?user_id=eq.$KlinikId&id=eq.$($g.Id)$($g.Suzgec)&select=id" $g.Yama 'return=representation'
            if (@($r | Where-Object { $null -ne $_ }).Count -gt 0) { $DurumSozlugu[$g.Anahtar] = $g.Durum }
            else { $hata++; Write-SyncLog "$Tablo satırı bu sırada değişmiş, sonraki çalışmada yeniden denenecek." 'UYARI' }
        } catch {
            if ($_.Exception.Message -notmatch $SATIR_HATASI) { throw }
            $hata++
            Write-SyncLog "$Tablo güncellenemedi (kaynak: $($g.Anahtar)): $($_.Exception.Message)" 'HATA'
        }
    }
    return $hata
}

function Read-Durum {
    $j = $null
    if (Test-Path -LiteralPath $STATE_PATH) {
        try { $j = [System.IO.File]::ReadAllText($STATE_PATH) | ConvertFrom-Json }
        catch { Write-SyncLog 'Durum dosyası okunamadı, baştan oluşturulacak.' 'UYARI' }
    }
    return @{
        Imza       = [string](Get-Prop $j 'imza')
        VeriZamani = [string](Get-Prop $j 'veriZamani')
        Hastalar   = ConvertTo-Sozluk (Get-Prop $j 'hastalar' $null)
        Randevular = ConvertTo-Sozluk (Get-Prop $j 'randevular' $null)
        Vardiyalar = ConvertTo-Sozluk (Get-Prop $j 'vardiyalar' $null)
    }
}

function Save-Durum($Durum) {
    $j = [ordered]@{
        imza = $Durum.Imza; veriZamani = $Durum.VeriZamani
        hastalar = $Durum.Hastalar; randevular = $Durum.Randevular; vardiyalar = $Durum.Vardiyalar
    } | ConvertTo-Json -Depth 4 -Compress
    $gecici = "$STATE_PATH.tmp"
    [System.IO.File]::WriteAllText($gecici, $j, $UTF8)
    Move-Item -LiteralPath $gecici -Destination $STATE_PATH -Force
}

# ---------------------------------------------------------------------
# DRY-RUN RAPORU (hasta adı, telefon, TC içermez)
# ---------------------------------------------------------------------
# KONU alanına hasta adı da yazılabildiği için yalnızca bilinen klinik sözcükler gösterilir.
$KLINIK_SOZCUKLER = @('dolgu', 'kanal', 'dolum', 'tedavi', 'tedavisi', 'fiber', 'post', 'çekim', 'çekimi', 'diş', 'kontrol', 'muayene', 'detertraj', 'temizlik',
    'temizliği', 'taşı', 'küretaj', 'protez', 'implant', 'kron', 'köprü', 'zirkonyum', 'zirkon', 'ölçü', 'prova', 'provası', 'teslim', 'simantasyon', 'acil',
    'aparey', 'takma', 'takımı', 'flap', 'op', 'ortodonti', 'orto', 'tel', 'braket', 'bleaching', 'beyazlatma', 'lamina', 'kompozit', 'cerrahi', 'dikiş',
    'alma', 'alımı', 'film', 'panoramik', 'pansuman', 'ilk', 'son', 'seans', 've', 'gece', 'plağı', 'üst', 'alt', 'sağ', 'sol', 'yaş', 'gömülü',
    'amputasyon', 'retreatment', 'geçici', 'daimi', 'iptal', 'randevu', 'kaplama', 'konsültasyon', 'endo', 'restorasyon', 'onlay', 'inlay', 'overlay')

function Get-MaskeliKonu([string]$Konu) {
    if ($Konu -eq '') { return '(boş)' }
    $sozcuk = foreach ($s in $Konu.Split([char[]]' +/,-.()', [System.StringSplitOptions]::RemoveEmptyEntries)) {
        if ($KLINIK_SOZCUKLER -ccontains (Get-NormAd $s)) { Get-NormAd $s } else { '***' }
    }
    return ($sozcuk -join ' ')
}

function New-Rapor($Cfg, $Kaynak, $Veri, $Hp, $Rp, $Vp, [bool]$Bagli, $Uyarilar) {
    $s = New-Object System.Collections.Generic.List[string]
    $doktorAdi = { param($k) $ad = [string]$Veri.DoktorAdlari[$k]; if ($ad) { $ad } else { $k } }
    $s.Add('MACRODENTAL SYNC - DRY-RUN RAPORU (ANONİM, SUPABASE''E YAZMA YAPILMADI)')
    $s.Add("Tarih            : $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')   Sürüm: $SURUM")
    $s.Add("Kaynak           : $($Kaynak.Ad) ($($Kaynak.Mod), veri zamanı $($Kaynak.Zaman.ToLocalTime().ToString('yyyy-MM-dd HH:mm')))")
    $s.Add("Başlangıç tarihi : $($Cfg.Baslangic)")
    $baglanti = if ($Bagli) { 'bağlı (salt okuma)' } else { 'BAĞLI DEĞİL - mevcut kayıtlarla eşleştirme yapılamadı, tümü "yeni" görünür' }
    $s.Add("Supabase         : $baglanti")
    foreach ($u in $Uyarilar) { $s.Add("UYARI            : $u") }

    $s.Add(''); $s.Add('--- HASTALAR ---')
    foreach ($k in $Hp.Say.Keys) { $s.Add(('  {0,-24}: {1}' -f $k, $Hp.Say[$k])) }
    $s.Add(''); $s.Add('--- RANDEVULAR ---')
    foreach ($k in $Rp.Say.Keys) { $s.Add(('  {0,-24}: {1}' -f $k, $Rp.Say[$k])) }
    $s.Add('  Doktor bazlı:')
    foreach ($k in $Rp.Doktor.Keys) {
        $bag = if (Test-Guid ([string]$Cfg.Esleme[$k])) { '' } else { '  (Supabase doktor_id tanımlı değil)' }
        $s.Add(('    {0,-30}: {1}{2}' -f (& $doktorAdi $k), $Rp.Doktor[$k], $bag))
    }
    $s.Add(''); $s.Add('--- VARDİYALAR (isimsiz kutulardan) ---')
    foreach ($k in $Vp.Tip.Keys) { $s.Add(('  {0,-24}: {1}' -f $k, $Vp.Tip[$k])) }
    foreach ($k in $Vp.Say.Keys) { $s.Add(('  {0,-24}: {1}' -f $k, $Vp.Say[$k])) }

    $s.Add(''); $s.Add('--- ÖRNEK RANDEVULAR (son 10, anonim) ---')
    foreach ($r in @($Rp.Ornek | Sort-Object { $_.Tarih + $_.Bas } -Descending | Select-Object -First 10)) {
        $konu = if ($r.Konu) { $r.Konu } else { $r.Aciklama }
        $s.Add(('  {0} {1}-{2} | {3,-14} | HASTA_*** | işlem: {4}' -f $r.Tarih, $r.Bas, $r.Bit, (& $doktorAdi $r.Kaynak), (Get-MaskeliKonu $konu)))
    }
    $s.Add(''); $s.Add('--- ÖRNEK VARDİYALAR (son 10) ---')
    foreach ($v in @($Vp.Ornek | Sort-Object { $_.Tarih + $_.Kaynak } -Descending | Select-Object -First 10)) {
        $s.Add(('  {0} | {1,-14} | {2}' -f $v.Tarih, (& $doktorAdi $v.Kaynak), $v.Tip))
    }
    return ($s -join "`r`n")
}

# ---------------------------------------------------------------------
# ANA AKIŞ
# ---------------------------------------------------------------------
function Write-UzakDurum($Cfg, [bool]$SatirVar, $Ozet) {
    $simdi = [datetime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ')
    $g = [ordered]@{ son_sync_zamani = $simdi; sync_surum = $SURUM; updated_at = $simdi }
    if ($null -ne $Ozet) { $g.son_sync_ozet = $Ozet }
    if ($SatirVar) {
        [void](Invoke-Sb 'PATCH' "macrodental_sync_config?user_id=eq.$($Cfg.KlinikId)" $g 'return=minimal')
    } else {
        $g.user_id = $Cfg.KlinikId
        $g.baslangic_tarihi = $Cfg.Baslangic
        $g.doktor_eslestirme = $Cfg.Esleme
        [void](Invoke-Sb 'POST' 'macrodental_sync_config' $g 'return=minimal')
    }
}

function Invoke-Sync {
    $cfg = Read-Config
    Update-Script $cfg
    if ($cfg.ServiceKey) {
        Write-SyncLog 'supabaseServiceRoleKey kullanılıyor: bu anahtar tüm veritabanına erişir. Yerine senkron için ayrı bir hesabın e-posta/şifresini kullanın.' 'UYARI'
    }
    $uyarilar = New-Object System.Collections.Generic.List[string]

    # 1) Supabase bağlantısı ve uzaktan kurallar
    $bagli = $false; $uzak = $null; $kimlikKolonu = $true
    if ($cfg.SupabaseVar) {
        Connect-Supabase $cfg
        $bagli = $true
        try {
            $r = Invoke-Sb 'GET' "macrodental_sync_config?user_id=eq.$($cfg.KlinikId)&select=*"
            $uzak = @($r | Where-Object { $null -ne $_ }) | Select-Object -First 1
            [void](Invoke-Sb 'GET' "randevular?user_id=eq.$($cfg.KlinikId)&select=macrodental_id&limit=1")
        } catch {
            if (-not $DryRun -or $_.Exception.Message -notmatch 'HTTP 4(00|04)') { throw }
            $kimlikKolonu = $false
            $uyarilar.Add('supabase_macrodental_sync.sql henüz çalıştırılmamış; yerel kurallar kullanıldı.')
        }
    } elseif (-not $DryRun) {
        throw 'Supabase bağlantı bilgileri eksik (supabaseUrl + supabaseServiceRoleKey ya da supabaseAnonKey/supabaseEmail/supabasePassword).'
    }
    if ($null -ne $uzak) {
        if (-not $uzak.aktif) {
            if (-not $DryRun) { Write-Host 'Senkronizasyon uzaktan kapatılmış (aktif = false).'; return }
            $uyarilar.Add('Senkronizasyon uzaktan kapatılmış (aktif = false).')
        }
        if ([string]$uzak.baslangic_tarihi -match $TARIH_RE) { $cfg.Baslangic = $uzak.baslangic_tarihi }
        $e = [ordered]@{}
        if ($null -ne $uzak.doktor_eslestirme) { foreach ($p in $uzak.doktor_eslestirme.PSObject.Properties) { $e[$p.Name] = ([string]$p.Value).Trim() } }
        if ($e.Count -gt 0) { $cfg.Esleme = $e }
    }
    if ($cfg.Baslangic -notmatch $TARIH_RE) { throw 'baslangicTarihi YYYY-AA-GG biçiminde olmalıdır.' }
    if ($cfg.Esleme.Count -eq 0) { throw 'doktorEslestirme boş: aktarılacak doktor tanımlı değil.' }

    if ($bagli) {
        # Servis anahtarı RLS'i aştığından doktorların bu kliniğe ait olduğu burada doğrulanır.
        $klinikDoktorlari = @((Get-SbSatirlar "doktorlar?user_id=eq.$($cfg.KlinikId)&select=id") | ForEach-Object { [string]$_.id })
        foreach ($k in @($cfg.Esleme.Keys)) {
            if ($klinikDoktorlari -notcontains $cfg.Esleme[$k]) {
                if (-not $DryRun) { throw "doktorEslestirme geçersiz: $k bu klinikte kayıtlı bir doktora bağlı değil." }
                $uyarilar.Add("$k bu klinikte kayıtlı bir doktora bağlı değil.")
            }
        }
    }
    # Eşleştirilmemiş doktorların günleri dry-run'da birbirine karışmasın.
    if ($DryRun) { foreach ($k in @($cfg.Esleme.Keys)) { if (-not (Test-Guid $cfg.Esleme[$k])) { $cfg.Esleme[$k] = "tanimsiz:$k" } } }

    # 2) Kaynak
    $kuralImza = "$SURUM|$($cfg.KlinikId)|$($cfg.Baslangic)|" + ((@($cfg.Esleme.Keys) | Sort-Object | ForEach-Object { "$_=$($cfg.Esleme[$_])" }) -join ';')
    $durum = Read-Durum
    $kaynak = Open-Kaynak $cfg $kuralImza
    $zamanMetni = $kaynak.Zaman.ToString('yyyy-MM-ddTHH:mm:ssZ')
    if (-not $DryRun) {
        if ($durum.Imza -ceq $kaynak.Imza) {
            Write-UzakDurum $cfg ($null -ne $uzak) $null
            Write-Host "Değişiklik yok ($($kaynak.Ad))."
            return
        }
        # Canlı veriden sonra daha eski bir yedeğe düşülürse yeni kayıtlar silinmiş görünür; uygulanmaz.
        $sonVeri = @($durum.VeriZamani, [string](Get-Prop (Get-Prop $uzak 'son_sync_ozet' $null) 'veriZamani')) | Sort-Object | Select-Object -Last 1
        if ($sonVeri -and [string]::CompareOrdinal($zamanMetni, $sonVeri) -lt 0) {
            Write-SyncLog "Kaynak ($($kaynak.Ad)) son aktarılan veriden eski, atlandı." 'UYARI'
            return
        }
    }
    $veri = Read-Kaynak $cfg $kaynak

    # 3) Mevcut kayıtlar ve plan
    $mHasta = @(); $mRandevu = @(); $mVardiya = @()
    if ($bagli) {
        $u = "user_id=eq.$($cfg.KlinikId)"
        $ek = if ($kimlikKolonu) { ',macrodental_id' } else { '' }
        $mHasta = Get-SbSatirlar "hastalar?$u&select=id,hasta_adi,telefon,tc_no,dogum_tarihi$ek"
        $alan = "id,tarih,baslangic_saati,bitis_saati,hasta,doktor_id,dis_no,islem,durum,not_text$ek"
        $mRandevu = Get-SbSatirlar "randevular?$u&tarih=gte.$($cfg.Baslangic)&select=$alan"
        if ($kimlikKolonu) { $mRandevu.AddRange((Get-SbSatirlar "randevular?$u&tarih=lt.$($cfg.Baslangic)&macrodental_id=neq.&select=$alan")) }
        $mVardiya = Get-SbSatirlar "vardiyalar?$u&tarih=gte.$($cfg.Baslangic)&select=id,tarih,doktor_key,vardiya_tipi,not_text"
    }
    $hp = New-HastaPlani $veri $mHasta $durum $cfg.KlinikId
    $rp = New-RandevuPlani $cfg $veri $mRandevu $hp $durum
    $vp = New-VardiyaPlani $cfg $veri $mVardiya $durum
    foreach ($x in $rp.Uyari) { $uyarilar.Add($x) }

    if ($DryRun) {
        $rapor = New-Rapor $cfg $kaynak $veri $hp $rp $vp $bagli $uyarilar
        Write-Host $rapor
        if ($DryRunReportPath) {
            $yol = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($DryRunReportPath)
            [System.IO.File]::WriteAllText($yol, $rapor, (New-Object System.Text.UTF8Encoding($true)))
            Write-Host "`r`nRapor kaydedildi: $yol"
        }
        return
    }

    # 4) Yazma (önce hastalar: randevular ada göre bağlanır)
    foreach ($x in $uyarilar) { Write-SyncLog $x 'UYARI' }
    $hata = 0
    $durum.Imza = ''
    $durum.VeriZamani = $zamanMetni
    try {
        $hata += Invoke-Plan 'hastalar' $hp $durum.Hastalar $cfg.KlinikId
        $hata += Invoke-Plan 'randevular' $rp $durum.Randevular $cfg.KlinikId
        $hata += Invoke-Plan 'vardiyalar' $vp $durum.Vardiyalar $cfg.KlinikId
        # Hatalı satır varsa imza boş kalır ve sonraki çalışma yeniden dener.
        if ($hata -eq 0) { $durum.Imza = $kaynak.Imza }
    } finally { Save-Durum $durum }

    $ozet = [ordered]@{
        kaynak = $kaynak.Mod; veriZamani = $zamanMetni; hata = $hata; uyari = @($uyarilar)
        hastalar = $hp.Say; randevular = $rp.Say; vardiyalar = $vp.Say
    }
    Write-UzakDurum $cfg ($null -ne $uzak) $ozet
    Write-SyncLog ("{0}: hasta +{1} / tamamlanan {2}; randevu +{3} / bağlanan {4} / güncellenen {5} / iptal {6}; vardiya +{7} / güncellenen {8}; hata {9}" -f `
            $kaynak.Ad, $hp.Say.yeni, $hp.Say.tamamlanan, $rp.Say.yeni, $rp.Say.elleGirilenleBaglanan, $rp.Say.guncellenen, $rp.Say.iptalEdilen, $vp.Say.yeni, $vp.Say.guncellenen, $hata)
    if ($hata -gt 0) { $script:CikisKodu = 2 }
}

$script:CikisKodu = 0
$kilit = New-Object System.Threading.Mutex($false, 'Global\KlinikTakipMacroDentalSync')
$kilitAlindi = $false
try {
    try { $kilitAlindi = $kilit.WaitOne(0) } catch [System.Threading.AbandonedMutexException] { $kilitAlindi = $true }
    if (-not $kilitAlindi) { Write-Host 'Başka bir senkronizasyon çalışıyor, çıkılıyor.' }
    else { Invoke-Sync }
} catch {
    Write-SyncLog $_.Exception.Message 'HATA'
    $script:CikisKodu = 1
} finally {
    if ($kilitAlindi) { $kilit.ReleaseMutex() }
    $kilit.Dispose()
}
exit $script:CikisKodu
