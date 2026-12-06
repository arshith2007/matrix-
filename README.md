# Matrix Lab: Matrix-Based Image Transformation and Pixel Manipulation

## Run
Open `index.html` in any modern browser. No server or installation needed.

## Tech
- HTML5, CSS3, JavaScript (no libraries)
- Canvas API (`getImageData` / `putImageData`) for pixel access
- IndexedDB (browser database) to store saved presets

## Maths
- Geometry: 3x3 homogeneous matrix M = T · C · R · Sh · S · C⁻¹ using inverse mapping, so every output pixel (x, y) reads from M⁻¹ · [x, y, 1]ᵀ
- Colour: 3x3 colour matrix plus brightness and contrast
- Convolution: 3x3 kernel, divisor and bias, with clamped edges

## Files
- index.html: page layout
- css/style.css: styling
- js/app.js: transforms, filters, inspector, UI
- js/db.js: IndexedDB wrapper (add, list, delete presets)
