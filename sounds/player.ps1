# sidechess: plays the game's sounds on Windows, where the engine has no
# player of its own. The mod writes "<number> <pack>/<sound>" to the queue
# file; each new line plays that sound. Every pack under packs\ is loaded
# once at start, so changing the pack in the settings plays at once.
param([string]$Queue)

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$players = @{}
foreach ($dir in Get-ChildItem -Directory (Join-Path $here 'packs')) {
  foreach ($wav in Get-ChildItem -File (Join-Path $dir.FullName '*.wav')) {
    try {
      $p = New-Object System.Media.SoundPlayer $wav.FullName
      $p.Load()
      $players["$($dir.Name)/$($wav.BaseName)"] = $p
    } catch {
      # a file that does not load is simply not played
    }
  }
}

$last = ''
$idle = 0
while ($true) {
  $text = ''
  try { $text = [IO.File]::ReadAllText($Queue).Trim() } catch { $text = '' }
  if ($text -and $text -ne $last) {
    $last = $text
    $idle = 0
    $name = ($text -split ' ')[1]
    # A line from an older mod names only the sound: the first pack plays it.
    if ($name -and -not $name.Contains('/')) { $name = "A/$name" }
    if ($name -and $players.ContainsKey($name)) { $players[$name].Play() }
  }
  Start-Sleep -Milliseconds 15
  # Ends by itself when the mod has been quiet for six hours (Claude closed).
  $idle++
  if ($idle -gt 1440000) { exit }
}
