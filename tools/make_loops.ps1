# Делает бесшовные 6-секундные видеоциклы высокого качества из исходных 3D-кадров Nano Banana.
# 30 к/с, 180 кадров, CRF 18 (визуально без потерь), мягкая оптическая резкость и HD-постеры.
param(
  [string]$SourceDir = (Join-Path $PSScriptRoot 'raw-frames'),
  [string]$Assets = (Join-Path $PSScriptRoot '..\dashboard\assets')
)

$ErrorActionPreference = 'Stop'
$videoDir = Join-Path $Assets 'video'
$posterDir = Join-Path $Assets 'poster'
New-Item -ItemType Directory -Force -Path $videoDir, $posterDir | Out-Null

# name, source image, width, height, zoomBase, zoomAmp, xAmp, yAmp, crf
$clips = @(
  @('hero-bg',  'hero-bg.jpg',           1920, 1080, 1.06, 0.035,  0.014,  0.008, 18),
  @('problem',  'problem-hourglass.jpg', 1440,  810, 1.05, 0.032, -0.010,  0.006, 18),
  @('cause',    'evening-wave.jpg',      1440,  810, 1.06, 0.035,  0.014, -0.006, 18),
  @('solution', 'decision-prism.jpg',    1440,  810, 1.05, 0.032, -0.012,  0.007, 18),
  @('result',   'result-growth.jpg',     1440,  810, 1.06, 0.035,  0.012, -0.008, 18),
  @('funnel',   'funnel-glass.jpg',      1440,  810, 1.05, 0.032,  0.009,  0.008, 18),
  @('outsource','chaos-order.jpg',       1440,  810, 1.05, 0.030,  0.015,  0.005, 18),
  @('schedule', 'shift-grid.jpg',        1440,  810, 1.06, 0.035, -0.010, -0.006, 18),
  @('routing',  'hero-visual.jpg',       1440,  810, 1.05, 0.035,  0.012,  0.007, 18)
)

$frames = 180  # 6 с при 30 к/с
foreach ($c in $clips) {
  $name, $src, $w, $h, $zb, $za, $xa, $ya, $crf = $c
  $in = Join-Path $SourceDir $src
  if (-not (Test-Path $in)) { $in = Join-Path $Assets $src }
  if (-not (Test-Path $in)) { Write-Host "SKIP $name (нет $src)"; continue }
  $out = Join-Path $videoDir "$name.mp4"
  $poster = Join-Path $posterDir "$name.jpg"

  $vf = "scale=2880:-2:flags=lanczos," +
        "zoompan=z='$zb+$za*sin(2*PI*on/$frames)'" +
        ":x='iw/2-(iw/zoom/2)+iw*($xa)*sin(2*PI*on/$frames)'" +
        ":y='ih/2-(ih/zoom/2)+ih*($ya)*cos(2*PI*on/$frames)'" +
        ":d=1:s=${w}x${h}:fps=30," +
        "unsharp=5:5:0.45:5:5:0.0," +
        "eq=eval=frame:brightness='0.014*sin(2*PI*t/6)':saturation='1.03+0.03*sin(2*PI*t/6)'," +
        "format=yuv420p"

  & ffmpeg -hide_banner -loglevel error -y -loop 1 -i $in -vf $vf -frames:v $frames `
    -c:v libx264 -preset medium -crf $crf -profile:v high -pix_fmt yuv420p -movflags +faststart -an $out
  & ffmpeg -hide_banner -loglevel error -y -i $in -vf "scale=${w}:-2:flags=lanczos,unsharp=5:5:0.4:5:5:0.0" -q:v 2 $poster

  $kb = [math]::Round((Get-Item $out).Length / 1KB)
  $pkb = [math]::Round((Get-Item $poster).Length / 1KB)
  Write-Host ("OK  {0,-10} video={1,5} KB  poster={2,4} KB  {3}x{4}" -f $name, $kb, $pkb, $w, $h)
}
