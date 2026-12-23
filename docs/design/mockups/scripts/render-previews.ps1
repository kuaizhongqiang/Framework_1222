param(
  [string]$Browser = $env:MOCKUP_BROWSER,
  [string]$OutDir = '',
  [string]$SizeTag = '',
  [string[]]$Frames = @(
    'loading-progress',
    'loading-failed',
    'welcome',
    'login',
    'login-error',
    'catalog',
    'catalog-empty',
    'roam',
    'task',
    'task-paused',
    'task-done',
    'display'
  ),
  [string[]]$Themes = @('dark', 'light'),
  [string]$FloatState = '',
  [int]$Width = 1920,
  [int]$Height = 1080
)

$ErrorActionPreference = 'Stop'

if ($FloatState -and $FloatState -notin @('expanded', 'collapsed')) {
  Write-Error 'FloatState must be expanded or collapsed.'
  exit 1
}

if (-not $Browser) {
  $candidates = @(
    'C:\Program Files\Google\Chrome\Application\chrome.exe',
    'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
    'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
    'C:\Program Files\Microsoft\Edge\Application\msedge.exe'
  )
  foreach ($candidate in $candidates) {
    if (Test-Path -LiteralPath $candidate) {
      $Browser = $candidate
      break
    }
  }
}

if (-not $Browser -or -not (Test-Path -LiteralPath $Browser)) {
  Write-Error 'No Chromium browser found. Pass -Browser <path> or set MOCKUP_BROWSER.'
  exit 1
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$mockupDir = Split-Path -Parent $scriptDir
$pagePath = Join-Path $mockupDir 'mockups.html'
if ($OutDir) {
  if ([System.IO.Path]::IsPathRooted($OutDir)) {
    $outDir = $OutDir
  } else {
    $outDir = Join-Path $mockupDir $OutDir
  }
} else {
  $outDir = Join-Path $mockupDir 'preview'
}

if (-not (Test-Path -LiteralPath $pagePath)) {
  Write-Error ('Missing page: ' + $pagePath)
  exit 1
}

if (-not (Test-Path -LiteralPath $outDir)) {
  New-Item -ItemType Directory -Path $outDir | Out-Null
}

$pageUri = ([System.Uri]$pagePath).AbsoluteUri
$tempRoot = [System.IO.Path]::GetTempPath()

foreach ($theme in $Themes) {
  foreach ($frame in $Frames) {
    $url = $pageUri + '?shot=' + $frame + '&theme=' + $theme
    $fileStem = $frame
    if ($FloatState) {
      $url += '&float=' + $FloatState
      $fileStem += '-float-' + $FloatState
    }
    $outFile = Join-Path $outDir ($fileStem + '-' + $theme + $SizeTag + '.png')
    $profileDir = Join-Path $tempRoot ('mockup-render-' + [guid]::NewGuid().ToString('N'))
    # --force-prefers-reduced-motion makes stills deterministic (reduced-motion branch);
    # normal-motion animation is reviewed separately from stills.
    $browserArgs = @(
      '--headless=new',
      '--disable-gpu',
      '--hide-scrollbars',
      '--force-prefers-reduced-motion',
      '--no-first-run',
      '--no-default-browser-check',
      '--disable-extensions',
      '--disable-background-networking',
      '--force-device-scale-factor=1',
      '--virtual-time-budget=3000',
      ('--user-data-dir=' + $profileDir),
      ('--window-size=' + $Width + ',' + $Height),
      ('--screenshot=' + $outFile),
      $url
    )
    try {
      # Chrome 把写盘进度写到 stderr；PS 5.1 在 ErrorActionPreference=Stop 下会把它当终止错误。
      # 调用期间临时切到 SilentlyContinue，并保留写盘轮询以等待截图落盘。
      $previousErrorAction = $ErrorActionPreference
      $ErrorActionPreference = 'SilentlyContinue'
      & $Browser @browserArgs 2>&1 | Out-Null
      $ErrorActionPreference = $previousErrorAction
      for ($waitStep = 0; $waitStep -lt 240 -and -not (Test-Path -LiteralPath $outFile); $waitStep += 1) {
        Start-Sleep -Milliseconds 250
      }
      if (Test-Path -LiteralPath $outFile) {
        Start-Sleep -Milliseconds 500
      }
      if (-not (Test-Path -LiteralPath $outFile)) {
        Write-Error ('Screenshot was not written: ' + $outFile)
        exit 1
      }
      Write-Output ('[OK] ' + $frame + ' / ' + $theme + ' / float=' + $(if ($FloatState) { $FloatState } else { 'default' }) + ' -> ' + $outFile)
    } finally {
      if (Test-Path -LiteralPath $profileDir) {
        Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
  }
}
