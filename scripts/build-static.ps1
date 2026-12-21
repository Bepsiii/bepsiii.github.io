$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

function Read-Utf8([string]$path) {
    return [System.IO.File]::ReadAllText($path, $utf8NoBom)
}
function Write-Utf8([string]$path, [string]$content) {
    [System.IO.File]::WriteAllText($path, $content, $utf8NoBom)
}
function Minify-Css([string]$css) {
    $out = [regex]::Replace($css, '/\*[\s\S]*?\*/', '')
    $out = [regex]::Replace($out, '\s*\r?\n\s*', ' ')
    $out = [regex]::Replace($out, '\s{2,}', ' ')
    $out = [regex]::Replace($out, '\s*([{};,])\s*', '$1')
    $out = [regex]::Replace($out, ';\s*}', '}')
    return $out.Trim()
}
function Minify-Js([string]$js) {
    # Syntax-safe minifier: removes block comments, full-line // comments, blank lines, and indentation
    $lines = $js -split '\r?\n'
    $sb = New-Object System.Text.StringBuilder
    $inBlockComment = $false
    foreach ($line in $lines) {
        $t = $line.Trim()
        if ($inBlockComment) {
            $endIdx = $t.IndexOf('*/')
            if ($endIdx -ge 0) {
                $inBlockComment = $false
                $t = $t.Substring($endIdx + 2).Trim()
            } else { continue }
        }
        if ($t.StartsWith('/*')) {
            $endIdx = $t.IndexOf('*/', 2)
            if ($endIdx -ge 0) {
                $t = $t.Substring($endIdx + 2).Trim()
            } else {
                $inBlockComment = $true
                continue
            }
        }
        if (-not $t -or $t.StartsWith('//')) { continue }
        [void]$sb.Append($t).Append("`n")
    }
    return $sb.ToString().Trim()
}

# Parse top-level CSS blocks (rules and nested @media blocks) and keep only used Tailwind utilities
function Split-CssBlocks([string]$css) {
    $blocks = New-Object System.Collections.Generic.List[string]
    $depth = 0
    $start = 0
    $len = $css.Length
    for ($i = 0; $i -lt $len; $i++) {
        $ch = $css[$i]
        if ($ch -eq '{') { $depth++ }
        elseif ($ch -eq '}') {
            $depth--
            if ($depth -eq 0) {
                $blocks.Add($css.Substring($start, $i - $start + 1).Trim())
                $start = $i + 1
            }
        }
    }
    if ($start -lt $len) {
        $tail = $css.Substring($start).Trim()
        if ($tail) { $blocks.Add($tail) }
    }
    return $blocks
}

function Prune-UtilitiesCss([string]$css, [string]$corpus) {
    $clean = [regex]::Replace($css, '/\*[\s\S]*?\*/', '')
    $sb = New-Object System.Text.StringBuilder
    foreach ($block in (Split-CssBlocks $clean)) {
        if ($block.StartsWith('@media')) {
            $openIdx = $block.IndexOf('{')
            $header = $block.Substring(0, $openIdx + 1)
            $inner = $block.Substring($openIdx + 1, $block.Length - $openIdx - 2)
            $prunedInner = Prune-UtilitiesCss $inner $corpus
            if ($prunedInner.Length -gt 0) {
                [void]$sb.Append($header).Append($prunedInner).Append('}')
            }
            continue
        }
        if ($block.StartsWith('@')) {
            [void]$sb.Append($block)
            continue
        }
        $openIdx = $block.IndexOf('{')
        if ($openIdx -lt 0) { [void]$sb.Append($block); continue }
        $selector = $block.Substring(0, $openIdx)
        $classMatches = [regex]::Matches($selector, '\.((?:\\.|[a-zA-Z0-9_-])+)')
        if ($classMatches.Count -eq 0) {
            # Keep preflight / element / :root / ::backdrop rules
            [void]$sb.Append($block)
            continue
        }
        $keep = $false
        foreach ($m in $classMatches) {
            $rawCls = $m.Groups[1].Value -replace '\\(.)', '$1'
            # Strip trailing pseudo-states if any slipped in
            $baseToken = $rawCls
            if ($corpus.Contains($baseToken)) { $keep = $true; break }
        }
        if ($keep) { [void]$sb.Append($block) }
    }
    return $sb.ToString()
}

# Remove legacy monolithic bundle if present
$oldSiteCss = Join-Path $root 'assets\site.min.css'
if (Test-Path $oldSiteCss) { Remove-Item $oldSiteCss -Force }

# Build HTML + JS corpus (including header/footer) for accurate utility pruning
$corpusFiles = Get-ChildItem "$root\*" -Include *.html,*.js | Where-Object { $_.Name -ne 'resources1.html' }
$corpus = ($corpusFiles | ForEach-Object { Read-Utf8 $_.FullName }) -join "`n"
if ($corpus.Length -lt 10000) { throw "Corpus extraction failed (length=$($corpus.Length))" }

# 1. Build split, pruned, minified CSS bundles
$rawUtil = Read-Utf8 (Join-Path $root 'assets\utilities.css')
$prunedUtil = Prune-UtilitiesCss $rawUtil $corpus
Write-Output "Pruned utilities.css: $($rawUtil.Length) -> $($prunedUtil.Length) bytes"

$coreSources = @('style.css', 'refresh.css', 'site-refinement.css', 'polish.css', 'scenes.css')
$coreCss = Minify-Css ($prunedUtil + "`n" + (($coreSources | ForEach-Object { Read-Utf8 (Join-Path $root $_) }) -join "`n"))
Write-Utf8 (Join-Path $root 'assets\core.min.css') $coreCss
Write-Output "Built assets/core.min.css ($($coreCss.Length) bytes)"

$pagesCss = Minify-Css (Read-Utf8 (Join-Path $root 'pages.css'))
Write-Utf8 (Join-Path $root 'assets\pages.min.css') $pagesCss
Write-Output "Built assets/pages.min.css ($($pagesCss.Length) bytes)"

$setupCss = Minify-Css (Read-Utf8 (Join-Path $root 'setup-refinement.css'))
Write-Utf8 (Join-Path $root 'assets\setup.min.css') $setupCss
Write-Output "Built assets/setup.min.css ($($setupCss.Length) bytes)"

$readingCss = Minify-Css ((Read-Utf8 (Join-Path $root 'reading.css')) + "`n" + (Read-Utf8 (Join-Path $root 'vzmore-review.css')))
Write-Utf8 (Join-Path $root 'assets\reading.min.css') $readingCss
Write-Output "Built assets/reading.min.css ($($readingCss.Length) bytes)"

# 2. Bundle & minify JS assets
$appJs = (Minify-Js (Read-Utf8 (Join-Path $root 'main.js'))) + "`n" +
         (Minify-Js (Read-Utf8 (Join-Path $root 'enhancements.js'))) + "`n" +
         (Minify-Js (Read-Utf8 (Join-Path $root 'visual-polish.js')))
Write-Utf8 (Join-Path $root 'assets\app.min.js') $appJs
Write-Output "Built assets/app.min.js ($($appJs.Length) bytes)"

$jsSingles = @{
    'pages.js'              = 'assets\pages.min.js'
    'setup-explorer.js'     = 'assets\setup-explorer.min.js'
    'reading-experience.js' = 'assets\reading.min.js'
    'home-scene.js'         = 'assets\home-scene.min.js'
    'page-scenes.js'        = 'assets\page-scenes.min.js'
}
foreach ($srcName in $jsSingles.Keys) {
    $code = Minify-Js (Read-Utf8 (Join-Path $root $srcName))
    if ($srcName -in @('home-scene.js', 'page-scenes.js')) {
        $code = $code -replace '\./assets/vendor/three\.module\.min\.js', './vendor/three.module.min.js'
    }
    Write-Utf8 (Join-Path $root $jsSingles[$srcName]) $code
    Write-Output "Built $($jsSingles[$srcName]) ($($code.Length) bytes)"
}

# 3. Page metadata, per-route CSS/JS, and LCP image preloads
$baseUrl = 'https://bepsiii.github.io'
$defaultOgImage = "$baseUrl/images/optimized/setup-setup1-1280.webp"

$pageMeta = @{
    'index.html' = @{
        title   = 'Bepsi | Resources, gear & reviews'
        desc    = "Hardware resources, hands-on gear reviews, and Bepsi's PC, peripheral, and audio setup. Based in London."
        type    = 'website'
        img     = $defaultOgImage
        url     = "$baseUrl/"
        css     = @('assets/core.min.css')
        scripts = @('assets/app.min.js')
        modules = @('assets/home-scene.min.js')
        preload = '<link rel="preload" as="image" href="images/optimized/setup-setup1-1280.webp" imagesrcset="images/optimized/setup-setup1-640.webp 640w, images/optimized/setup-setup1-1280.webp 1280w" imagesizes="(max-width: 767px) 90vw, 560px" fetchpriority="high">'
    }
    'resources.html' = @{
        title   = 'Resource Library — Bepsi'
        desc    = 'Curated hardware spreadsheets, audio guides, keyboard tools, mouse battery specs, and display rankings.'
        type    = 'website'
        img     = $defaultOgImage
        url     = "$baseUrl/resources.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = ''
    }
    'setup.html' = @{
        title   = 'My Setup — Bepsi'
        desc    = 'Desktop PC (i7-13700K, RX 9070, Galahad II Lite), custom keyboards, Pulsar & Ninjutso mice, HD 580, FIIO K15, Letshuoer S12 Ultra, Yoga Pro 7a (2026), and Proxmox home server.'
        type    = 'website'
        img     = $defaultOgImage
        url     = "$baseUrl/setup.html"
        css     = @('assets/core.min.css', 'assets/setup.min.css')
        scripts = @('assets/app.min.js', 'assets/setup-explorer.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/desk-full-1600.webp" fetchpriority="high">'
    }
    'reviews.html' = @{
        title   = 'Hardware Reviews — Bepsi'
        desc    = 'Hands-on reviews and benchmarks of mini PCs, in-ear monitors, wireless audio, and 3D printed mouse mods.'
        type    = 'website'
        img     = "$baseUrl/images/optimized/vzmore-ix9-cover-1280.jpg"
        url     = "$baseUrl/reviews.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = '<link rel="preload" as="image" href="images/optimized/vzmore-ix9-cover-1280.jpg" imagesrcset="images/optimized/vzmore-ix9-cover-640.jpg 640w, images/optimized/vzmore-ix9-cover-1280.jpg 1280w" imagesizes="(max-width: 700px) 100vw, 60vw" fetchpriority="high">'
    }
    'about.html' = @{
        title   = 'About Me — Bepsi'
        desc    = 'Based in London. Focused on PC hardware, custom keyboards, Hi-Fi audio, and 3D printed peripherals.'
        type    = 'profile'
        img     = "$baseUrl/images/optimized/desk-full-1600.webp"
        url     = "$baseUrl/about.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = ''
    }
    'articles.html' = @{
        title   = 'Articles & Notes — Bepsi'
        desc    = 'Notes and upcoming technical guides on 3D printed mouse ergonomics, IEM acoustics, and compact PC builds.'
        type    = 'website'
        img     = $defaultOgImage
        url     = "$baseUrl/articles.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = ''
    }
    'contact.html' = @{
        title   = 'Contact — Bepsi'
        desc    = 'Have a question about a hardware resource, review, or piece of gear? Get in touch with Bepsi.'
        type    = 'website'
        img     = $defaultOgImage
        url     = "$baseUrl/contact.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = ''
    }
    'ascentcustoms.html' = @{
        title   = 'AscentCustoms Archive — Bepsi'
        desc    = 'Design notes and prototype showcase from an earlier 3D printed lightweight gaming mouse project.'
        type    = 'website'
        img     = "$baseUrl/images/optimized/slide1-1280.webp"
        url     = "$baseUrl/ascentcustoms.html"
        css     = @('assets/core.min.css', 'assets/pages.min.css')
        scripts = @('assets/app.min.js', 'assets/pages.min.js')
        modules = @('assets/page-scenes.min.js')
        preload = ''
    }
    'vzmoreix9max-review.html' = @{
        title   = 'VZMORE iX9 Max Mini PC Review — Bepsi'
        desc    = 'Intel Core Ultra 9 185H, Arc graphics, 65W vapour chamber thermals, gaming, Linux, and local AI benchmarks.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/vzmore-ix9-cover-1280.jpg"
        url     = "$baseUrl/vzmoreix9max-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/vzmore-ix9-cover-1280.jpg" imagesrcset="images/optimized/vzmore-ix9-cover-640.jpg 640w, images/optimized/vzmore-ix9-cover-1280.jpg 1280w" imagesizes="(max-width: 767px) 92vw, 560px" fetchpriority="high">'
    }
    'vzmoreax9max-review.html' = @{
        title   = 'VZMORE AX9 Max Mini PC Review — Bepsi'
        desc    = 'AMD Ryzen AI 9 HX 470 and Radeon 890M: gaming, 65W thermals, Linux home server testing, and local AI benchmarks.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/vzmore-cover-1280.webp"
        url     = "$baseUrl/vzmoreax9max-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/vzmore-cover-1280.webp" imagesrcset="images/optimized/vzmore-cover-640.webp 640w, images/optimized/vzmore-cover-1280.webp 1280w" imagesizes="(max-width: 767px) 92vw, 560px" fetchpriority="high">'
    }
    'geekoma5pro-review.html' = @{
        title   = 'GEEKOM A5 Pro (2026) Review — Bepsi'
        desc    = 'Hands-on review of the GEEKOM A5 Pro Zen 3 mini PC for desktop productivity and Proxmox homelab duties.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/geekom-cover-1280.webp"
        url     = "$baseUrl/geekoma5pro-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/geekom-cover-1280.webp" imagesrcset="images/optimized/geekom-cover-640.webp 640w, images/optimized/geekom-cover-1280.webp 1280w" imagesizes="(max-width: 767px) 92vw, 760px" fetchpriority="high">'
    }
    'spacetravel-review.html' = @{
        title   = 'Moondrop Space Travel Review — Bepsi'
        desc    = 'Hands-on review of the Moondrop Space Travel budget ANC wireless earbuds — tuning, comfort, and value.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/setup-reviews-spacetravels-moondrop_spacetravel_main-1280.webp"
        url     = "$baseUrl/spacetravel-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/setup-reviews-spacetravels-moondrop_spacetravel_main-1280.webp" fetchpriority="high">'
    }
    '7hzsonus-review.html' = @{
        title   = '7Hz Sonus Hybrid IEM Review — Bepsi'
        desc    = 'In-depth review of the 7Hz Sonus dual-driver hybrid in-ear monitors: tuning, fit, cable, and value.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/setup-reviews-sonus-7hz_sonus_main-1097.webp"
        url     = "$baseUrl/7hzsonus-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/setup-reviews-sonus-7hz_sonus_main-1097.webp" fetchpriority="high">'
    }
    'beanmouse-review.html' = @{
        title   = 'BeanMouse Small V2.1 Review — Bepsi'
        desc    = 'Hands-on review of the ultra-lightweight 3D printed BeanMouse fingertip shell mod for Razer Viper V2 Pro.'
        type    = 'article'
        img     = "$baseUrl/images/optimized/setup-reviews-beanmouse-beanmouse_main-1280.webp"
        url     = "$baseUrl/beanmouse-review.html"
        css     = @('assets/core.min.css', 'assets/reading.min.css')
        scripts = @('assets/app.min.js', 'assets/reading.min.js')
        modules = @()
        preload = '<link rel="preload" as="image" href="images/optimized/setup-reviews-beanmouse-beanmouse_main-1280.webp" fetchpriority="high">'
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

$varFontHref = 'https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400..600&amp;family=Plus+Jakarta+Sans:wght@400..800&amp;family=Space+Grotesk:wght@500..700&amp;display=swap'

$pagesToProcess = @('404.html') + $pageMeta.Keys
foreach ($name in $pagesToProcess) {
    $filePath = Join-Path $root $name
    if (-not (Test-Path $filePath)) { continue }
    $html = Read-Utf8 $filePath
    $is404 = ($name -eq '404.html')

    # Domain, theme-color, favicon & variable font updates
    $html = $html -replace 'https://bepsi\.dev', $baseUrl
    $html = $html -replace 'content="#080d18"', 'content="#0b0c0e"'
    $html = $html -replace 'content="#0c0d10"', 'content="#0b0c0e"'
    $html = $html -replace '(/|)resources1\.html', '$1resources.html'
    $html = [regex]::Replace($html, 'https://fonts\.googleapis\.com/css2\?[^"]+', $varFontHref)
    $html = [regex]::Replace($html, '<link[^>]+rel="icon"[^>]*>', ('<link rel="icon" type="image/png" href="' + $(if ($is404) { '/images/optimized/favicon-64.png' } else { 'images/optimized/favicon-64.png' }) + '">'))
    $html = [regex]::Replace($html, '<a\b([^>]*?\btarget="_blank")(?![^>]*\brel=)([^>]*)>', '<a$1 rel="noopener noreferrer"$2>')

    # Strip old preloads, local CSS, local scripts, and SEO tags before emitting unified head block
    $html = [regex]::Replace($html, '\s*<link[^>]+rel="preload"[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<link[^>]+rel="stylesheet"[^>]+href="(?!https://)[^"]+"[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<link[^>]+rel="canonical"[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<meta[^>]+(property="og:[^"]+"|property="article:[^"]+"|name="twitter:[^"]+"|name="description"|name="robots")[^>]*>', '')
    $html = [regex]::Replace($html, '\s*<script[^>]+src="(?!https://)[^"]+"[^>]*></script>', '')
    $html = [regex]::Replace($html, '\s*<script[^>]+type="application/ld\+json"[^>]*>[\s\S]*?</script>', '')

    if ($is404) {
        $metaBlock = @"
    <meta name="robots" content="noindex">
    <meta name="description" content="404 Not Found — Bepsi">
    <link rel="stylesheet" href="/assets/core.min.css">
    <link rel="stylesheet" href="/assets/pages.min.css">
    <script src="/assets/app.min.js" defer></script>
    <script src="/assets/pages.min.js" defer></script>
"@
    } else {
        $m = $pageMeta[$name]
        $escapedTitle = [System.Security.SecurityElement]::Escape($m.title)
        $escapedDesc  = [System.Security.SecurityElement]::Escape($m.desc)
        $cssTags = ($m.css | ForEach-Object { "    <link rel=`"stylesheet`" href=`"$_`">" }) -join "`n"
        $scriptTags = ($m.scripts | ForEach-Object { "    <script src=`"$_`" defer></script>" }) -join "`n"
        $modTags = if ($m.modules.Count -gt 0) { "`n" + (($m.modules | ForEach-Object { "    <script type=`"module`" src=`"$_`"></script>" }) -join "`n") } else { '' }
        $preloadTag = if ($m.preload) { "`n    $($m.preload)" } else { '' }
        $extraJsonLd = if ($name -eq 'index.html') {
            "`n    <script type=`"application/ld+json`">{`"@context`":`"https://schema.org`",`"@type`":`"WebSite`",`"name`":`"Bepsi`",`"url`":`"https://bepsiii.github.io/`",`"description`":`"$($m.desc)`"}</script>"
        } else { '' }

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
    <meta name="twitter:image" content="$($m.img)">$preloadTag
$cssTags
$scriptTags$modTags$extraJsonLd
"@
    }

    $html = $html -replace '</head>', "$metaBlock`n</head>"

    # Pre-render updated header & footer directly into placeholders
    $partials = Get-PrerenderedPartials $name
    $html = [regex]::Replace($html, '<div id="header-placeholder"[^>]*>[\s\S]*?</div>(?=\s*(<main|<noscript))', "<div id=`"header-placeholder`" data-prerendered=`"true`">`n$($partials.header)`n</div>")
    if ($html -match '<div id="header-placeholder"></div>') {
        $html = $html -replace '<div id="header-placeholder"></div>', "<div id=`"header-placeholder`" data-prerendered=`"true`">`n$($partials.header)`n</div>"
    }
    $html = [regex]::Replace($html, '<div id="footer-placeholder"[^>]*>[\s\S]*?</div>(?=\s*</body>)', "<div id=`"footer-placeholder`" data-prerendered=`"true`">`n$($partials.footer)`n</div>")
    if ($html -match '<div id="footer-placeholder"></div>') {
        $html = $html -replace '<div id="footer-placeholder"></div>', "<div id=`"footer-placeholder`" data-prerendered=`"true`">`n$($partials.footer)`n</div>"
    }

    Write-Utf8 $filePath $html
}
Write-Output "Built & optimized all $($pagesToProcess.Count) pages."
