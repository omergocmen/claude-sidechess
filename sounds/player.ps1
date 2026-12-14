# sidechess: plays the game's sounds on Windows, where the engine has no
# player of its own. The mod writes "<number> <sound>" to the queue file; each
# new line plays the sound of that name from this folder, loaded once.
param([string]$Queue)

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$players = @{}
foreach ($name in 'move', 'capture', 'check', 'select', 'start', 'found', 'win', 'lose', 'draw') {
  $p = New-Object System.Media.SoundPlayer (Join-Path $here "$name.wav")
  $p.Load()
  $players[$name] = $p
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
    if ($players.ContainsKey($name)) { $players[$name].Play() }
  }
  Start-Sleep -Milliseconds 15
  # Ends by itself when the mod has been quiet for six hours (Claude closed).
  $idle++
  if ($idle -gt 1440000) { exit }
}
