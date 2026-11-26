# HINTON EDIT 0.2 - bo cai tu dong cho Windows
# Cai vao o E (neu co), chuyen du lieu tu ban cai cu, cai Python/FFmpeg/Node, thu vien, bo dung hinh, tao bieu tuong.
$ErrorActionPreference = "Continue"
$ProgressPreference = "SilentlyContinue"
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
$Here = Split-Path -Parent $MyInvocation.MyCommand.Path
$Log = Join-Path $Here "cai_dat.log"
Start-Transcript -Path $Log -Force | Out-Null

function Step($m) { Write-Host ""; Write-Host "==> $m" -ForegroundColor Yellow }
function Ok($m)   { Write-Host "    [OK] $m" -ForegroundColor Green }
function Fail($m) { Write-Host ""; Write-Host "[LOI] $m" -ForegroundColor Red; Write-Host "Chi tiet: $Log"; Stop-Transcript | Out-Null; Read-Host "Nhan Enter de dong"; exit 1 }
function Refresh-Path {
  $m = [Environment]::GetEnvironmentVariable("Path", "Machine"); $u = [Environment]::GetEnvironmentVariable("Path", "User")
  $env:Path = "$m;$u;$env:LOCALAPPDATA\Microsoft\WinGet\Links;$env:ProgramFiles\nodejs"
}
function Has-Winget { [bool](Get-Command winget -ErrorAction SilentlyContinue) }

if (Test-Path "E:\") { $App = "E:\HintonEdit" } else { $App = Join-Path $env:LOCALAPPDATA "HintonEdit" }
$Old = Join-Path $env:LOCALAPPDATA "HintonEdit"
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "      CAI DAT HINTON EDIT 0.2" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "Thu muc cai dat: $App"

# 0. Tat app dang chay ----------------------------------------------------------
Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -and ($_.CommandLine -like "*HintonEdit*run.py*" -or $_.CommandLine -like "*HintonEdit*render.mjs*") } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
Start-Sleep -Seconds 1

# 1. Giai nen ------------------------------------------------------------------
Step "1/8 Giai nen app"
$Zip = Join-Path $Here "HintonEdit.zip"
if (-not (Test-Path $Zip)) { Fail "Khong thay file HintonEdit.zip canh bo cai." }
$Tmp = Join-Path $env:TEMP "hinton_unzip"
if (Test-Path $Tmp) { Remove-Item $Tmp -Recurse -Force }
try { Expand-Archive -Path $Zip -DestinationPath $Tmp -Force -ErrorAction Stop } catch { Fail "Giai nen loi: $_" }
New-Item -ItemType Directory -Force -Path $App | Out-Null
robocopy (Join-Path $Tmp "hinton-edit") $App /E /NFL /NDL /NJH /NJS /NP /XD ".venv" "models" "projects" "node_modules" | Out-Null
foreach ($d in "models","projects","config") { New-Item -ItemType Directory -Force -Path (Join-Path $App $d) | Out-Null }
Remove-Item $Tmp -Recurse -Force
Ok "Da chep app vao $App"

# 2. Chuyen du lieu tu ban cai cu (o C) sang o moi -------------------------------
Step "2/8 Chuyen du lieu cu sang $App"
if ((Test-Path $Old) -and ($Old -ne $App)) {
  foreach ($d in "models","projects") {
    $src = Join-Path $Old $d
    if (Test-Path $src) { robocopy $src (Join-Path $App $d) /E /MOVE /NFL /NDL /NJH /NJS /NP | Out-Null }
  }
  $cfg = Join-Path $Old "config\settings.json"
  if ((Test-Path $cfg) -and -not (Test-Path (Join-Path $App "config\settings.json"))) { Copy-Item $cfg (Join-Path $App "config\settings.json") }
  $left = @(Get-ChildItem (Join-Path $Old "projects") -Recurse -File -ErrorAction SilentlyContinue).Count + @(Get-ChildItem (Join-Path $Old "models") -Recurse -File -ErrorAction SilentlyContinue).Count
  if ($left -eq 0) { Remove-Item $Old -Recurse -Force -ErrorAction SilentlyContinue; Ok "Da chuyen mo hinh + du an, go ban cu o o C" }
  else { Write-Host "    [!] Con $left file chua chuyen duoc, giu lai $Old" -ForegroundColor DarkYellow }
} else { Ok "Khong co du lieu cu can chuyen" }

# 3. Python --------------------------------------------------------------------
Step "3/8 Kiem tra Python"
Refresh-Path
function Find-Python {
  foreach ($v in "3.12","3.11","3.13") { try { $p = & py "-$v" -c "import sys;print(sys.executable)" 2>$null; if ($LASTEXITCODE -eq 0 -and $p) { return $p.Trim() } } catch {} }
  foreach ($v in "312","311","313") { $c = Join-Path $env:LOCALAPPDATA "Programs\Python\Python$v\python.exe"; if (Test-Path $c) { return $c } }
  return $null
}
$Py = Find-Python
if (-not $Py) {
  if (-not (Has-Winget)) { Fail "Chua co Python 3.12 va khong co winget." }
  winget install -e --id Python.Python.3.12 --scope user --silent --accept-source-agreements --accept-package-agreements | Out-Host
  Refresh-Path; $Py = Find-Python
  if (-not $Py) { Fail "Cai Python khong thanh cong." }
}
Ok "Python: $Py"

# 4. FFmpeg --------------------------------------------------------------------
Step "4/8 Kiem tra FFmpeg"
function Find-FFmpeg {
  $c = Get-Command ffmpeg -ErrorAction SilentlyContinue
  if ($c) { return (Split-Path -Parent $c.Source) }
  foreach ($r in @("$env:LOCALAPPDATA\Microsoft\WinGet\Packages", "$env:ProgramFiles\ffmpeg", "C:\ffmpeg")) {
    if (Test-Path $r) { $f = Get-ChildItem -Path $r -Recurse -Filter ffmpeg.exe -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($f -and (Test-Path (Join-Path $f.DirectoryName "ffprobe.exe"))) { return $f.DirectoryName } }
  }
  return $null
}
$FF = Find-FFmpeg
if (-not $FF) {
  winget install -e --id Gyan.FFmpeg --silent --accept-source-agreements --accept-package-agreements | Out-Host
  Refresh-Path; $FF = Find-FFmpeg
  if (-not $FF) { Fail "Cai FFmpeg khong thanh cong." }
}
[IO.File]::WriteAllText((Join-Path $App "config\ffmpeg_dir.txt"), $FF)
Ok "FFmpeg: $FF"

# 5. Node.js (cho bo dung hinh Remotion) ---------------------------------------
Step "5/8 Kiem tra Node.js"
function Find-Node {
  $c = Get-Command node -ErrorAction SilentlyContinue
  if ($c) { return $c.Source }
  foreach ($p in @("$env:ProgramFiles\nodejs\node.exe", "$env:LOCALAPPDATA\Programs\nodejs\node.exe")) { if (Test-Path $p) { return $p } }
  return $null
}
$Node = Find-Node
if (-not $Node) {
  if (-not (Has-Winget)) { Fail "Chua co Node.js va khong co winget. Cai Node.js LTS tai nodejs.org roi chay lai." }
  winget install -e --id OpenJS.NodeJS.LTS --silent --accept-source-agreements --accept-package-agreements | Out-Host
  Refresh-Path; $Node = Find-Node
  if (-not $Node) { Fail "Cai Node.js khong thanh cong." }
}
[IO.File]::WriteAllText((Join-Path $App "config\node_path.txt"), $Node)
$Npm = Join-Path (Split-Path -Parent $Node) "npm.cmd"
Ok "Node.js: $Node"

# 6. Thu vien Python + bo dung hinh ---------------------------------------------
Step "6/8 Cai thu vien (vai phut)"
$Venv = Join-Path $App ".venv"; $VPy = Join-Path $Venv "Scripts\python.exe"
if (-not (Test-Path $VPy)) { & $Py -m venv $Venv; if ($LASTEXITCODE -ne 0) { Fail "Khong tao duoc moi truong Python." } }
& $VPy -m pip install --upgrade pip --quiet --disable-pip-version-check
& $VPy -m pip install -r (Join-Path $App "requirements.txt") --disable-pip-version-check
if ($LASTEXITCODE -ne 0) { Fail "Cai thu vien Python loi (kiem tra mang)." }
if (Get-Command nvidia-smi -ErrorAction SilentlyContinue) {
  # Card NVIDIA -> thu vien cuBLAS/cuDNN de nghe chu bang GPU (khoang 1 GB, loi thi van chay CPU)
  & $VPy -m pip install "nvidia-cublas-cu12" "nvidia-cudnn-cu12>=9,<10" --disable-pip-version-check
  if ($LASTEXITCODE -eq 0) { Ok "Da cai thu vien GPU (NVIDIA)" }
}
Push-Location (Join-Path $App "renderer")
& $Npm install --omit=dev --no-audit --no-fund
$npmOk = $LASTEXITCODE
if ($npmOk -eq 0) { & $Node "scripts\ensure-browser.mjs" }
Pop-Location
if ($npmOk -ne 0) { Fail "Cai bo dung hinh (npm) loi." }
Ok "Da cai xong thu vien va bo dung hinh"

# 7. Mo hinh nghe chu ----------------------------------------------------------
Step "7/8 Mo hinh nghe chu tieng Viet"
Push-Location $App
$env:PYTHONIOENCODING = "utf-8"
& $VPy -m engine.prefetch
Pop-Location
Ok "Mo hinh san sang"

# 8. Bieu tuong ----------------------------------------------------------------
Step "8/8 Tao bieu tuong Hinton Edit"
$Launcher = Join-Path $App "HintonEdit.bat"
@"
@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Hinton Edit - dong cua so nay de tat app
".venv\Scripts\python.exe" run.py
"@ | Set-Content -Path $Launcher -Encoding ASCII
$Icon = Join-Path $App "assets\hinton.ico"
$Shell = New-Object -ComObject WScript.Shell
foreach ($t in @((Join-Path ([Environment]::GetFolderPath("Desktop")) "Hinton Edit.lnk"), (Join-Path ([Environment]::GetFolderPath("Programs")) "Hinton Edit.lnk"))) {
  $s = $Shell.CreateShortcut($t)
  $s.TargetPath = $Launcher; $s.Arguments = ""; $s.WorkingDirectory = $App
  $s.IconLocation = "$Icon,0"; $s.WindowStyle = 7; $s.Description = "Hinton Edit - dung video tu dong"
  $s.Save()
}
Ok "Bieu tuong 'Hinton Edit' ngoai Desktop tro toi $App"

Write-Host ""
Write-Host "=============================================" -ForegroundColor Green
Write-Host "   CAI DAT XONG! Bam dup 'Hinton Edit' ngoai Desktop." -ForegroundColor Green
Write-Host "=============================================" -ForegroundColor Green
Stop-Transcript | Out-Null
Start-Process -FilePath $Launcher -WorkingDirectory $App -WindowStyle Minimized
Start-Sleep -Seconds 4
