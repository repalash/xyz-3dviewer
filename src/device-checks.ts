export function isMobileCheck(): boolean {
    if ('maxTouchPoints' in navigator) return navigator.maxTouchPoints > 0;

    const mQ = matchMedia?.('(pointer:coarse)');
    if (mQ?.media === '(pointer:coarse)') return !!mQ.matches;

    if ('orientation' in window) return true;

    return /\b(BlackBerry|webOS|iPhone|IEMobile)\b/i.test((navigator as any).userAgent) ||
        /\b(Android|Windows Phone|iPad|iPod)\b/i.test((navigator as any).userAgent);
}

// todo use something like
// https://github.com/gkjohnson/webgl-gpu-power-estimation-data
// https://github.com/gkjohnson/webgl-gpu-power-estimation
// https://www.notebookcheck.net/Mobile-Graphics-Cards-Benchmark-List.844.0.html
export function isHighPerformanceCheck() {
    let isHighPerformance = true;
    if ((navigator.hardwareConcurrency || 1) < 4) return false;
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl');
    if (!gl) return false
    const debugInfo = gl.getExtension("WEBGL_debug_renderer_info");
    if (!debugInfo) return isHighPerformance
    // const vendor = gl.getParameter(debugInfo.UNMASKED_VENDOR_WEBGL);
    const renderer: string = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
    if (renderer.includes('Apple')) {
        if (
            !renderer.match(/Apple M\d/) &&
            !renderer.match(/Apple GPU/) &&
            !renderer.match(/Apple A1[4-9]/)
        ) isHighPerformance = false;
        if(
            renderer.match(/Apple M1[,$]/) // disable for m1
        ) isHighPerformance = false;
    } else if (renderer.includes('Adreno')) {
        if (!renderer.match(/Adreno [5-9]/)) isHighPerformance = false;
    } else if (renderer.includes('Intel')) {
        if (!renderer.match(/UHD/) &&
            !renderer.match(/Graphics 6/)) isHighPerformance = false;
    } else if (!renderer.toUpperCase().includes('NVIDIA') && !renderer.toUpperCase().includes('RADEON')) {
        isHighPerformance = false;
    }
    return isHighPerformance
}
