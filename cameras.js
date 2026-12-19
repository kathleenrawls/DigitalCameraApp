const CAMERAS = [
  {
    id: 'everyday',
    name: 'Daylight 400',
    description: 'Soft warm fade for everyday & portraits',
    badgeText: 'DAY 400',
    // Shelf Appearance (Warm Cream & Tortoiseshell)
    bodyGradient: 'linear-gradient(145deg, #d6c7b2, #9c8870)',
    lensBorder: '#292524',
    labelBg: '#292524',
    labelColor: '#f5f0e6',
    // Soft Warm Instagram-Ready Look
    scale: 1,
    cssFilter: 'contrast(0.94) brightness(1.04) saturate(1.08) sepia(0.14)',
    tintOverlay: 'rgba(255, 210, 165, 0.08)',
    blendMode: 'screen',
    vignette: 0.22,
    grain: 0.05,
    dateStamp: false
  },
  {
    id: 'food',
    name: 'Bistro 400',
    description: 'Warm, crisp & appetizing for food & cafes',
    badgeText: 'BISTRO 400',
    // Shelf Appearance (Terracotta & Warm Cream)
    bodyGradient: 'linear-gradient(145deg, #c2593f, #7c2d12)',
    lensBorder: '#fed7aa',
    labelBg: '#fef3c7',
    labelColor: '#7c2d12',
    // Food & Indoor Lighting Optimization (Warmth + Clarity, minimal shadow crush)
    scale: 1,
    cssFilter: 'contrast(1.08) brightness(1.06) saturate(1.26) sepia(0.12)',
    tintOverlay: 'rgba(255, 190, 120, 0.07)',
    blendMode: 'source-over',
    vignette: 0.12, // Very light vignette so the whole table stays bright
    grain: 0.03,    // Ultra-fine grain so food textures stay appetizing
    dateStamp: false
  },
  {
    id: 'landscape',
    name: 'Vista 100',
    description: 'Rich greens & deep skies for landscapes',
    badgeText: 'VISTA 100',
    // Shelf Appearance (Forest Green & Brushed Brass)
    bodyGradient: 'linear-gradient(145deg, #1b5e3a, #0f3822)',
    lensBorder: '#d1fae5',
    labelBg: '#ffffff',
    labelColor: '#0f3822',
    // Slide-Film Landscape Look (Punchy contrast, rich blues/greens, no sepia mud)
    scale: 1,
    cssFilter: 'contrast(1.22) brightness(1.01) saturate(1.32) hue-rotate(-4deg)',
    tintOverlay: 'rgba(25, 150, 170, 0.05)',
    blendMode: 'source-over',
    vignette: 0.3,
    grain: 0.04,    // Low ISO 100 fine grain for crisp distant details
    dateStamp: false
  },
  {
    id: 'coffeenoir',
    name: 'Coffee Noir',
    description: 'Dramatic warm monochrome for street & night',
    badgeText: 'CN 400',
    // Shelf Appearance (Deep Crimson & Charcoal)
    bodyGradient: 'linear-gradient(145deg, #372b1e, #24150c)',
    lensBorder: '#d6d3d1',
    labelBg: '#ede8dc',
    labelColor: '#8b7220',
    // Warm Silver Monochrome
    scale: 1,
    cssFilter: 'brightness(92%) contrast(130%) grayscale(100%) sepia(40%)',
    tintOverlay: 'rgba(255, 47, 0, 0.1)',
    blendMode: 'darken',
    vignette: 0.42,
    grain: 0.1,
    dateStamp: false
  },
    {
    id: 'vintage70s',
    name: 'Archive 76',
    description: 'Faded brown shadows & warm 70s print tone',
    badgeText: '1976',
    // Shelf Appearance (Retro Mustard & Warm Brown)
    bodyGradient: 'linear-gradient(145deg, #b47b38, #5c3a18)',
    lensBorder: '#fde68a',
    labelBg: '#4a3245',
    labelColor: '#fde68a',
    // Combined Vintage Washout + Aged Print Settings
    scale: 1,
    cssFilter: 'blur(0.45px) contrast(1.08) brightness(1.04) saturate(0.82) sepia(0.28)',
    tintOverlay: 'rgba(78, 62, 46, 0.82)',
    blendMode: 'lighten', 
    vignette: 0.36,
    grain: 0.09,
    dateStamp: false
  },
    {
    id: 'nightlights',
    name: 'NightLight 800',
    description: 'Glowing holiday lights & deep night shadows',
    badgeText: '800 NIGHT',
    // Shelf Appearance (Midnight Navy & Warm Gold)
    bodyGradient: 'linear-gradient(145deg, #1e293b, #090d16)',
    lensBorder: '#f59e0b',
    labelBg: '#f59e0b',
    labelColor: '#090d16',
    // Distinct Tungsten Night Film & Light Bloom
    scale: 1,
    cssFilter: 'contrast(1.3) brightness(0.92) saturate(1.42) hue-rotate(12deg)',
    tintOverlay: 'rgba(10, 45, 95, 0.22)', // Noticeable cool tungsten blue cast
    blendMode: 'screen',
    bloom: 0.55,                           // Makes bright bulbs & highlights softly radiate
    vignette: 0.45,
    grain: 0.09,
    dateStamp: false
  }
];
