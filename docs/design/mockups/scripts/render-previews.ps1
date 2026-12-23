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
  [int]$Width = 1920,
  [int]$Height = 1080
)

$ErrorActionPreference = 'Stop'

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
    $outFile = Join-Path $outDir ($frame + '-' + $theme + $SizeTag + '.png')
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
      ('--user-data-dir=' + $profileDir),
      ('--window-size=' + $Width + ',' + $Height),
      ('--screenshot=' + $outFile),
      $url
    )
    try {
      & $Browser @browserArgs | Out-Null
      if ($LASTEXITCODE -ne 0) {
        Write-Error ('Browser failed for ' + $frame + ' (' + $theme + '): exit ' + $LASTEXITCODE)
        exit 1
      }
      if (-not (Test-Path -LiteralPath $outFile)) {
        Write-Error ('Screenshot was not written: ' + $outFile)
        exit 1
      }
      Write-Output ('[OK] ' + $frame + ' / ' + $theme + ' -> ' + $outFile)
    } finally {
      if (Test-Path -LiteralPath $profileDir) {
        Remove-Item -LiteralPath $profileDir -Recurse -Force -ErrorAction SilentlyContinue
      }
    }
  }
}
