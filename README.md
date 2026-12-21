# Folio — Lector de libros con páginas en 3D y lectura rápida

Folio abre tus **PDF**, **EPUB** y **TXT** y los muestra como un libro de papel abierto sobre una mesa: tapas, grosor de las hojas, curvatura junto al lomo y una animación 3D realista al pasar cada página. Con el botón del rayo, el mismo libro se lee **palabra a palabra** a la velocidad que elijas (funciones integradas de ReadMaster).

Todo funciona en tu navegador. Los libros se guardan en tu dispositivo y no se envían a ningún sitio. Una vez instalada, la app funciona **sin conexión a Internet**.

---

## Cómo ponerla en marcha

La app es una carpeta de archivos estáticos: no necesita servidor propio, base de datos ni instalación de programas.

> Abrir `index.html` con doble clic **no funciona**: los navegadores bloquean los módulos y el modo sin conexión en archivos locales (`file://`). Hay que servir la carpeta por HTTP, como se explica abajo.

### Opción 1 · Probarla en tu ordenador (2 minutos)

Abre una terminal en esta carpeta y ejecuta **una** de estas órdenes:

```bash
python -m http.server 8000      # si tienes Python
npx serve .                     # si tienes Node.js
```

Abre `http://localhost:8000` en Chrome, Edge o Firefox. En Chrome y Edge aparece el icono **Instalar** en la barra de direcciones.

### Opción 2 · Usarla en el móvil y en cualquier ordenador (recomendada)

Para instalarla en el móvil hace falta una dirección **https**. La forma gratuita más sencilla es **GitHub Pages**:

1. Crea un repositorio nuevo en GitHub, por ejemplo `folio`.
2. Sube **el contenido** de esta carpeta (no la carpeta en sí) a la rama `main`.
3. En el repositorio, ve a **Settings → Pages**, elige *Deploy from a branch*, rama `main` y carpeta `/ (root)`, y pulsa **Save**.
4. Al cabo de un minuto tendrás la app en `https://TU-USUARIO.github.io/folio/`.

También sirven Netlify (arrastrando la carpeta a *app.netlify.com/drop*), Cloudflare Pages o cualquier alojamiento web.

### Opción 3 · App Android (APK)

Este repositorio genera la APK automáticamente con GitHub Actions (archivo `.github/workflows/android-apk.yml`), usando [Capacitor](https://capacitorjs.com) para envolver la misma app web en una app nativa.

- Cada vez que se sube un cambio a `main`, GitHub compila, firma y publica **Folio.apk** en la sección **Releases** del repositorio.
- Para instalarla: abre `https://github.com/jrsarcay/Folio/releases/latest` en el móvil, descarga **Folio.apk** y ábrela. Si Android lo pide, permite instalar apps de esa fuente.
- Las versiones nuevas se instalan encima de la anterior sin perder la biblioteca, porque siempre se firman con la misma clave (`android-extra/folio-release.p12`, cifrada).
- La contraseña de esa clave **no** está en el repositorio: se guarda como secreto `FOLIO_KS_PASS` en *Settings → Secrets and variables → Actions*.
- En la app Android, el botón Atrás cierra paneles y sale del libro, y las copias de seguridad se guardan con el menú Compartir (Drive, Archivos, correo…).

### Instalarla como aplicación

- **Android (Chrome):** menú ⋮ → *Instalar aplicación* (o *Añadir a pantalla de inicio*).
- **iPhone / iPad (Safari):** botón Compartir → *Añadir a pantalla de inicio*.
- **Windows, Mac y Linux (Chrome o Edge):** icono de instalar en la barra de direcciones.
- Dentro de la app: botón **⋯** de la biblioteca → *Instalar Folio como aplicación*.

La primera vez que se abre, la app descarga y guarda todo lo necesario (unos 7 MB). A partir de ahí funciona sin conexión.

---

## Qué incluye

**Lectura**
- Libro abierto a doble página, con tapas, guardas marmoladas, bloque de hojas cuyo grosor cambia según avanzas, y sombra en el lomo.
- Paso de página en 3D: la hoja se levanta, se curva (en diagonal si la coges por la esquina), deja ver su reverso, transparenta un poco el texto del otro lado y proyecta sombra al caer.
- Controles: tocar los bordes, arrastrar la esquina, deslizar el dedo, teclado (← → espacio) y botones. Con ratón, la esquina se levanta al acercarte.
- En el móvil en vertical, la cámara enfoca una página cada vez y se desliza a la siguiente.
- Saltos largos con varias hojas pasando a la vez, y botón «Volver» para regresar.
- Zoom (doble toque, pellizco o rueda), con más resolución al ampliar.
- Pantalla completa, modo nocturno, brillo, velocidad de la animación, tres fondos y sonido de papel (desactivable).

**PDF** (con PDF.js): se respetan la maquetación, las tipografías, las tablas y las imágenes; se usa el índice del propio PDF; las páginas se cargan poco a poco, así que los documentos largos no saturan la memoria.

**EPUB** (EPUB 2 y 3): capítulos, índice con anclas, cursivas, negritas, versalitas, alineaciones, sangrías, citas, listas, imágenes con pie y portada real. Cuatro tamaños de letra que recolocan las páginas sin perder la posición.

**TXT**: detecta la codificación (UTF-8, UTF-16 o Windows-1252), une las líneas cortadas y reconoce los capítulos.

**Lectura rápida** (botón del rayo, o ⋯ de cada libro → *Lectura rápida*)
- De 50 a 1500 palabras por minuto (PPM), sin retraso acumulado: a 300 PPM, 200 ms por palabra. Se puede cambiar mientras lees.
- Dos modos: palabra a palabra (1, 2 o 3 a la vez, con la letra central resaltada y líneas guía) o texto completo que se desplaza solo. En este último, toca una palabra para seguir desde ella.
- Empieza en la página que tienes abierta. Al volver, el libro 3D se abre por donde lo dejaste.
- Frase anterior y siguiente (mantén pulsado para ir por párrafos), y saltos a capítulo, página, porcentaje o texto buscado.
- 11 tipografías (incluidas Lexend, Atkinson Hyperlegible y OpenDyslexic), tamaño, grosor, interlineado, 6 temas y colores propios.
- Comprensión: preguntas tipo test, de verdadero o falso y generales, y resumen con frases clave. Se generan en el dispositivo, sin IA externa.
- Estadísticas: palabras, tiempo, PPM, comprensión, gráfico de 14 días y sesiones.
- PDF: se quitan cabeceras, pies y números de página. Si es un escaneado, se ofrece reconocer el texto (OCR en español o inglés).
- Teclado: espacio inicia o pausa, ← → cambian de frase, ↑ ↓ cambian la velocidad.

**Compartir y abrir con**: con la app instalada, Folio aparece en *Compartir* de Android y en *Abrir con* de Windows, Mac y Linux (Chrome o Edge).

**Biblioteca**: importación desde el selector o arrastrando archivos, miniaturas, buscador, filtros (Leyendo, Sin empezar, Terminados, PDF, EPUB, TXT), orden, estantería con lecturas en curso, ficha de cada libro, edición de título y autor, marcadores con nota, última posición de cada libro y copias de seguridad (.json con el progreso, o .zip con la biblioteca completa).

---

## Privacidad y datos

- Al importar un libro se guarda **una copia** en el almacenamiento del navegador (IndexedDB). El archivo original no se modifica.
- Nada sale de tu dispositivo. La app no tiene servidor, analítica ni cuentas.
- Si borras los datos del navegador, la biblioteca también se borra. Haz una copia de vez en cuando desde **⋯ → Copias de seguridad**.

## Limitaciones conocidas

- El reconocimiento de texto necesita conexión la primera vez (6 a 9 MB según el idioma). Después funciona sin conexión. En la APK va incluido.
- «Compartir con Folio» y «Abrir con» funcionan en la versión instalada desde el navegador, no en la APK.
- Las preguntas de comprensión se crean con reglas: funcionan bien con prosa, pero no «entienden» el texto.
- En los PDF con varias columnas o tablas, la lectura rápida puede mezclar párrafos.
- Los libros con DRM (protección anticopia de algunas tiendas) no se pueden abrir.
- Los PDF con contraseña todavía no se abren.
- En los EPUB, las fuentes incluidas en el libro se sustituyen por EB Garamond, y las tablas se muestran simplificadas.
- Los EPUB de maquetación fija (cómics, álbumes) se ven, pero quedan mejor en PDF.

## Estructura

```
index.html              la aplicación (interfaz, motor 3D, lectores PDF/EPUB/TXT, biblioteca)
rapida/nucleo.js        lectura rápida: motor PPM, texto de los PDF, preguntas y resumen
rapida/ui.js, .css      lectura rápida: pantallas
rapida/fonts/, ocr/     tipografías y reconocimiento de texto (tesseract.js)
manifest.webmanifest    datos para instalarla
sw.js                   service worker: la guarda para usarla sin conexión
android-extra/          iconos Android y clave de firma cifrada para la APK
.github/workflows/      compilación automática de la APK
icons/                  iconos de la app
vendor/                 three.js (3D), PDF.js (PDF), JSZip (EPUB), fuentes EB Garamond e Inter
vendor/licenses/        licencias de esas librerías y fuentes (MIT, Apache 2.0, OFL)
```

Para publicar una actualización, sustituye los archivos. Si cambias alguno a mano, cambia también el valor de `CACHE` en `sw.js` (cualquier texto que empiece por `folio-`). El service worker detecta la versión nueva y la instala; los usuarios la ven en la siguiente apertura.
