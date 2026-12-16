# Делает бесшовные 6-секундные видеоциклы из статичных 3D-кадров Nano Banana.
# Камера движется по синусоиде (наезд + дрейф + дыхание света), поэтому кадр 144 == кадр 0.
param(
  [string]$Assets = (Join-Path $PSScriptRoot '..\dashboard\assets')
)

$ErrorActionPreference = 'Stop'
$videoDir = Join-Path $Assets 'video'
$posterDir = Join-Path $Assets 'poster'
New-Item -ItemType Directory -Force -Path $videoDir, $posterDir | Out-Null

# name, source image, width, height, zoomBase, zoomAmp, xAmp, yAmp, crf
$clips = @(
  @('hero-bg',  'hero-bg.jpg',           1280, 720, 1.08, 0.05,  0.016,  0.010, 26),
  @('problem',  'problem-hourglass.jpg',  854, 480, 1.07, 0.045, -0.012, 0.008, 27),
  @('cause',    'evening-wave.jpg',       854, 480, 1.08, 0.05,  0.018,  -0.008, 27),
  @('solution', 'decision-prism.jpg',     854, 480, 1.07, 0.05,  -0.014, 0.009, 27),
  @('result',   'result-growth.jpg',      854, 480, 1.08, 0.05,  0.014,  -0.010, 27),
  @('funnel',   'funnel-glass.jpg',       854, 480, 1.07, 0.045, 0.010,  0.010, 27),
  @('outsource','chaos-order.jpg',        854, 480, 1.07, 0.04,  0.020,  0.006, 27),
  @('schedule', 'shift-grid.jpg',         854, 480, 1.08, 0.05,  -0.012, -0.008, 27),
  @('routing',  'hero-visual.jpg',        854, 480, 1.07, 0.05,  0.014,  0.008, 27)
)

$frames = 144  # 6 c при 24 к/с
foreach ($c in $clips) {
  $name, $src, $w, $h, $zb, $za, $xa, $ya, $crf = $c
  $in = Join-Path $Assets $src
  if (-not (Test-Path $in)) { Write-Host "SKIP $name (нет $src)"; continue }
  $out = Join-Path $videoDir "$name.mp4"
  $poster = Join-Path $posterDir "$name.jpg"

  $vf = "scale=3840:-2:flags=lanczos," +
        "zoompan=z='$zb+$za*sin(2*PI*on/$frames)'" +
        ":x='iw/2-(iw/zoom/2)+iw*($xa)*sin(2*PI*on/$frames)'" +
        ":y='ih/2-(ih/zoom/2)+ih*($ya)*cos(2*PI*on/$frames)'" +
        ":d=1:s=${w}x${h}:fps=24," +
        "eq=eval=frame:brightness='0.018*sin(2*PI*t/6)':saturation='1.04+0.04*sin(2*PI*t/6)'," +
        "format=yuv420p"

  & ffmpeg -hide_banner -loglevel error -y -loop 1 -i $in -vf $vf -frames:v $frames `
    -c:v libx264 -preset slow -crf $crf -profile:v high -pix_fmt yuv420p -movflags +faststart -an $out
  & ffmpeg -hide_banner -loglevel error -y -i $in -vf "scale=${w}:-2:flags=lanczos" -q:v 4 $poster

  $kb = [math]::Round((Get-Item $out).Length / 1KB)
  Write-Host ("OK  {0,-10} {1,5} KB  {2}x{3}" -f $name, $kb, $w, $h)
}
