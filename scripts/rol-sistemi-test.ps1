# Rol sistemi yetki testini canlı veritabanında, sonunda ROLLBACK ile çalıştırır (kalıcı değişiklik yok).
#   -WithMigration : migration henüz uygulanmamışsa onu da aynı transaction içinde uygular.
param([switch]$WithMigration)

$root = Split-Path -Parent $PSScriptRoot
$ref = (Get-Content -Raw "$root\supabase\.temp\linked-project.json" | ConvertFrom-Json).ref
$enc = New-Object Text.UTF8Encoding $false
$sql = "begin;`n"
if ($WithMigration) { $sql += [IO.File]::ReadAllText("$root\supabase_rol_sistemi.sql") + "`n" }
$sql += [IO.File]::ReadAllText("$root\scripts\rol-sistemi-test.sql") + "`nrollback;`n"
$tmp = Join-Path $env:TEMP "kt_rol_test_$PID.sql"
[IO.File]::WriteAllText($tmp, $sql, $enc)
try {
  Push-Location $root
  npx --no-install supabase db query --remote=$ref --yes --output-format json -f $tmp
} finally {
  Pop-Location
  Remove-Item $tmp -Force -ErrorAction SilentlyContinue
}
