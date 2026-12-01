$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Utf8([string]$path) {
    return [System.IO.File]::ReadAllText($path, $utf8NoBom)
}
function Write-Utf8([string]$path, [string]$content) {
    [System.IO.File]::WriteAllText($path, $content, $utf8NoBom)
}

# 1. Remove unused / dead files
$deadFiles = @(
    'background-animation.js',
    'favicon.svg',
    'components.html',
    'template.html',
    'images\slide3.jpg',
    'images\slide4.jpg'
)
foreach ($rel in $deadFiles) {
    $p = Join-Path $root $rel
    if (Test-Path $p) { Remove-Item $p -Force; Write-Output "Removed dead file: $rel" }
}

# 2. Promote resources1.html -> resources.html and write redirect stub
$resNew = Join-Path $root 'resources.html'
$resOld = Join-Path $root 'resources1.html'
if (-not (Test-Path $resNew) -and (Test-Path $resOld)) {
    $rawRes = Read-Utf8 $resOld
    $rawRes = $rawRes -replace 'class="editorial-page resources1-page', 'class="editorial-page resources-page resources1-page'
    Write-Utf8 $resNew $rawRes
    Write-Output "Created resources.html from resources1.html"
}

$redirectStub = @"
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="robots" content="noindex">
    <link rel="canonical" href="https://bepsiii.github.io/resources.html">
    <meta http-equiv="refresh" content="0; url=resources.html">
    <title>Redirecting to Resources — Bepsi</title>
    <script>location.replace('resources.html' + location.search + location.hash);</script>
</head>
<body style="background:#080d18;color:#e2e8f0;font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:100vh;margin:0">
    <p>Redirecting to <a href="resources.html" style="color:#60a5fa">Resources</a>…</p>
</body>
</html>
"@
Write-Utf8 $resOld $redirectStub

# 3. Bundle & minify CSS into assets/site.min.css
$cssSources = @(
    'assets\utilities.css',
    'style.css',
    'refresh.css',
    'site-refinement.css',
    'polish.css',
    'scenes.css',
    'pages.css',
    'setup-refinement.css',
    'reading.css',
    'vzmore-review.css'
)
$combinedCss = ($cssSources | ForEach-Object { Read-Utf8 (Join-Path $root $_) }) -join "`n"
# Strip CSS comments safely
$minCss = [regex]::Replace($combinedCss, '/\*[\s\S]*?\*/', '')
# Collapse newlines and repeated spaces (preserving single spaces for calc/color-mix)
$minCss = [regex]::Replace($minCss, '\s*\r?\n\s*', ' ')
$minCss = [regex]::Replace($minCss, '\s{2,}', ' ')
$minCss = [regex]::Replace($minCss, '\s*([{};,])\s*', '$1')
$minCss = [regex]::Replace($minCss, ';\s*}', '}')
$bundlePath = Join-Path $root 'assets\site.min.css'
Write-Utf8 $bundlePath $minCss.Trim()
Write-Output "Built assets/site.min.css ($((Get-Item $bundlePath).Length) bytes)"

# 4. Page SEO / Open Graph metadata definitions
$baseUrl = 'https://bepsiii.github.io'
$defaultOgImage = "$baseUrl/images/optimized/setup-setup1-1280.webp"

$pageMeta = @{
    'index.html' = @{
        title = 'Bepsi | Resources, gear & reviews'
        desc  = "Hardware resources, hands-on gear reviews, and Bepsi's PC, peripheral, and audio setup. Based in London."
        type  = 'website'
        img   = $defaultOgImage
        url   = "$baseUrl/"
    }
    'resources.html' = @{
        title = 'Resource Library — Bepsi'
        desc  = 'Curated hardware spreadsheets, audio guides, keyboard tools, mouse battery specs, and display rankings.'
        type  = 'website'
        img   = $defaultOgImage
        url   = "$baseUrl/resources.html"
    }
    'setup.html' = @{
        title = 'My Setup & Battlestation — Bepsi'
        desc  = 'Workstation specifications, custom keyboards, mice, audiophile headphones, Proxmox home lab, and desk hardware.'
        type  = 'website'
        img   = $defaultOgImage
        url   = "$baseUrl/setup.html"
    }
    'reviews.html' = @{
        title = 'Hardware Reviews — Bepsi'
        desc  = 'Hands-on reviews and benchmarks of mini PCs, in-ear monitors, wireless audio, and 3D printed mouse mods.'
        type  = 'website'
        img   = "$baseUrl/images/optimized/vzmore-ix9-cover-1280.jpg"
        url   = "$baseUrl/reviews.html"
    }
    'about.html' = @{
        title = 'About Me — Bepsi'
        desc  = 'Based in London. Focused on PC hardware, custom keyboards, Hi-Fi audio, and 3D printed peripherals.'
        type  = 'profile'
        img   = "$baseUrl/images/optimized/desk-full-1600.webp"
        url   = "$baseUrl/about.html"
    }
    'articles.html' = @{
        title = 'Articles & Notes — Bepsi'
        desc  = 'Notes and upcoming technical guides on 3D printed mouse ergonomics, IEM acoustics, and compact PC builds.'
        type  = 'website'
        img   = $defaultOgImage
        url   = "$baseUrl/articles.html"
    }
    'contact.html' = @{
        title = 'Contact — Bepsi'
        desc  = 'Have a question about a hardware resource, review, or piece of gear? Get in touch with Bepsi.'
        type  = 'website'
        img   = $defaultOgImage
        url   = "$baseUrl/contact.html"
    }
    'ascentcustoms.html' = @{
        title = 'AscentCustoms Archive — Bepsi'
        desc  = 'Design notes and prototype showcase from an earlier 3D printed lightweight gaming mouse project.'
        type  = 'website'
        img   = "$baseUrl/images/optimized/slide1-1280.webp"
        url   = "$baseUrl/ascentcustoms.html"
    }
    'vzmoreix9max-review.html' = @{
        title = 'VZMORE iX9 Max Mini PC Review — Bepsi'
        desc  = 'Intel Core Ultra 9 185H, Arc graphics, 65W vapour chamber thermals, gaming, Linux, and local AI benchmarks.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/vzmore-ix9-cover-1280.jpg"
        url   = "$baseUrl/vzmoreix9max-review.html"
    }
    'vzmoreax9max-review.html' = @{
        title = 'VZMORE AX9 Max Mini PC Review — Bepsi'
        desc  = 'AMD Ryzen AI 9 HX 470 and Radeon 890M: gaming, 65W thermals, Linux home server testing, and local AI benchmarks.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/vzmore-cover-1280.webp"
        url   = "$baseUrl/vzmoreax9max-review.html"
    }
    'geekoma5pro-review.html' = @{
        title = 'GEEKOM A5 Pro (2026) Review — Bepsi'
        desc  = 'Hands-on review of the GEEKOM A5 Pro Zen 3 mini PC for desktop productivity and Proxmox homelab duties.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/geekom-cover-1280.webp"
        url   = "$baseUrl/geekoma5pro-review.html"
    }
    'spacetravel-review.html' = @{
        title = 'Moondrop Space Travel Review — Bepsi'
        desc  = 'Hands-on review of the Moondrop Space Travel budget ANC wireless earbuds — tuning, comfort, and value.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/setup-reviews-spacetravels-moondrop_spacetravel_main-1280.webp"
        url   = "$baseUrl/spacetravel-review.html"
    }
    '7hzsonus-review.html' = @{
        title = '7Hz Sonus Hybrid IEM Review — Bepsi'
        desc  = 'In-depth review of the 7Hz Sonus dual-driver hybrid in-ear monitors: tuning, fit, cable, and value.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/setup-reviews-sonus-7hz_sonus_main-1097.webp"
        url   = "$baseUrl/7hzsonus-review.html"
    }
    'beanmouse-review.html' = @{
        title = 'BeanMouse Small V2.1 Review — Bepsi'
        desc  = 'Hands-on review of the ultra-lightweight 3D printed BeanMouse fingertip shell mod for Razer Viper V2 Pro.'
        type  = 'article'
        img   = "$baseUrl/images/optimized/setup-reviews-beanmouse-beanmouse_main-1280.webp"
        url   = "$baseUrl/beanmouse-review.html"
    }
}

$headerTemplate = (Read-Utf8 (Join-Path $root 'header.html')).Trim()
$footerTemplate = (Read-Utf8 (Join-Path $root 'footer.html')).Trim()

function Get-PrerenderedPartials([string]$pageName) {
    $is404 = ($pageName -eq '404.html')
    $h = $headerTemplate
    $f = $footerTemplate
    if ($is404) {
        $h = [regex]::Replace($h, '(href|src)="(?!(https?:|mailto:|#))([^"]+)"', '$1="/$3"')
        $f = [regex]::Replace($f, '(href|src)="(?!(https?:|mailto:|#))([^"]+)"', '$1="/$3"')
        return @{ header = $h; footer = $f }
    }
    $activeTarget = switch -Regex ($pageName) {
        '^resources\.html$' { 'resources.html' }
        '^setup\.html$'     { 'setup.html' }
        '^reviews\.html$'   { 'reviews.html' }
        '-review\.html$'    { 'reviews.html' }
        '^about\.html$'     { 'about.html' }
        default             { '' }
    }
    if ($activeTarget) {
        $h = $h -replace "href=`"$activeTarget`" class=`"nav-link-item", "href=`"$activeTarget`" aria-current=`"page`" class=`"nav-link-item active"
        $h = $h -replace "href=`"$activeTarget`" class=`"mobile-nav-item", "href=`"$activeTarget`" aria-current=`"page`" class=`"mobile-nav-item active"
    }
    return @{ header = $h; footer = $f }
}

$pagesToProcess = @('404.html') + $pageMeta.Keys
foreach ($name in $pagesToProcess) {
    $filePath = Join-Path $root $name
    if (-not (Test-Path $filePath)) { continue }
    $html = Read-Utf8 $filePath
    $is404 = ($name -eq '404.html')
    $prefix = if ($is404) { '/' } else { '' }

    # Domain & clean URL replacements
    $html = $html -replace 'https://bepsi\.dev', $baseUrl
    $html = $html -replace '(/|)resources1\.html', '$1resources.html'

    # Ensure external target="_blank" links have rel="noopener noreferrer"
    $html = [regex]::Replace($html, '<a\b([^>]*?\btarget="_blank")(?![^>]*\brel=)([^>]*)>', '<a$1 rel="noopener noreferrer"$2>')

    # Remove header/footer fetch preloads
    $html = [regex]::Replace($html, '\s*<link[^>]+href="[^"]*(header|footer)\.html"[^>]*>', '')

    # Remove old local stylesheet links (keep Google Fonts stylesheet)
    $html = [regex]::Replace($html, '\s*<link[^>]+rel="stylesheet"[^>]+href="/?(assets/utilities|assets/site\.min|style|refresh|site-refinement|polish|scenes|pages|setup-refinement|reading|vzmore-review)\.css"[^>]*>', '')

    # Remove existing canonical / og:* / twitter:* / description / robots / ld+json so we emit a clean unified block
    $html = [regex]::Replace($html, '\s*<link[^>]+rel="canonical"[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<meta[^>]+(property="og:[^"]+"|property="article:[^"]+"|name="twitter:[^"]+"|name="description"|name="robots")[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<script[^>]+type="application/ld\+json"[^>]*>[\s\S]*?</script>', '')

    # Remove blocking or duplicate main.js / visual-polish.js tags so we standardize placement
    $html = [regex]::Replace($html, '\s*<script[^>]+src="/?main\.js"[^>]*></script>', '')
    $html = [regex]::Replace($html, '\s*<script[^>]+src="/?visual-polish\.js"[^>]*></script>', '')

    # Build clean metadata + CSS + core deferred script block
    if ($is404) {
        $metaBlock = @"
    <meta name="robots" content="noindex">
    <meta name="description" content="404 Not Found — Bepsi">
    <link rel="stylesheet" href="/assets/site.min.css">
    <script src="/main.js" defer></script>
"@
    } else {
        $m = $pageMeta[$name]
        $escapedTitle = [System.Security.SecurityElement]::Escape($m.title)
        $escapedDesc  = [System.Security.SecurityElement]::Escape($m.desc)
        $polishScript = if ($name -notmatch '-review\.html$') { "`n    <script src=`"visual-polish.js`" defer></script>" } else { '' }
        $extraJsonLd = ''
        if ($name -eq 'index.html') {
            $extraJsonLd = "`n    <script type=`"application/ld+json`">{`"@context`":`"https://schema.org`",`"@type`":`"WebSite`",`"name`":`"Bepsi`",`"url`":`"https://bepsiii.github.io/`",`"description`":`"$($m.desc)`"}</script>"
        }
        $metaBlock = @"
    <meta name="description" content="$escapedDesc">
    <link rel="canonical" href="$($m.url)">
    <meta property="og:site_name" content="Bepsi">
    <meta property="og:title" content="$escapedTitle">
    <meta property="og:description" content="$escapedDesc">
    <meta property="og:type" content="$($m.type)">
    <meta property="og:url" content="$($m.url)">
    <meta property="og:image" content="$($m.img)">
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="$escapedTitle">
    <meta name="twitter:description" content="$escapedDesc">
    <meta name="twitter:image" content="$($m.img)">
    <link rel="stylesheet" href="assets/site.min.css">
    <script src="main.js" defer></script>$polishScript$extraJsonLd
"@
    }

    $html = $html -replace '</head>', "$metaBlock`n</head>"

    # Pre-render header & footer directly into placeholders
    $partials = Get-PrerenderedPartials $name
    $html = [regex]::Replace($html, '<div id="header-placeholder"[^>]*>[\s\S]*?</div>(?=\s*(<main|<div class="bg-grid-pattern|<noscript))', "<div id=`"header-placeholder`" data-prerendered=`"true`">`n$($partials.header)`n</div>")
    if ($html -match '<div id="header-placeholder"></div>') {
        $html = $html -replace '<div id="header-placeholder"></div>', "<div id=`"header-placeholder`" data-prerendered=`"true`">`n$($partials.header)`n</div>"
    }
    $html = [regex]::Replace($html, '<div id="footer-placeholder"[^>]*>[\s\S]*?</div>(?=\s*</body>)', "<div id=`"footer-placeholder`" data-prerendered=`"true`">`n$($partials.footer)`n</div>")
    if ($html -match '<div id="footer-placeholder"></div>') {
        $html = $html -replace '<div id="footer-placeholder"></div>', "<div id=`"footer-placeholder`" data-prerendered=`"true`">`n$($partials.footer)`n</div>"
    }

    Write-Utf8 $filePath $html
    Write-Output "Optimized & pre-rendered: $name"
}
