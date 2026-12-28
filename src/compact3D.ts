// Only the authenticated Wi-Fi bundle includes the rendered stills and smaller model.
export const compact3D=!!document.querySelector('meta[name="park-wifi"]')&&(
  matchMedia('(pointer:coarse)').matches||/iPhone|iPad|iPod|Version\/.*Safari/.test(navigator.userAgent))
