# 🎄 Amigo Invisible · Navidad 2026

Una web sencilla para organizar el amigo invisible: cargás los nombres, hacés el sorteo y enviás un enlace personal por WhatsApp. Al abrirlo, cada participante ve **directamente a quién le tiene que regalar**, sin registrarse ni tocar un botón para revelar el resultado.

**Presupuesto opcional por regalo**. Si lo dejás vacío, no se muestra ninguna referencia al presupuesto en el sorteo, los mensajes ni los resultados personales. Diseño navideño adaptable a celulares, ilustraciones propias y papelitos animados que respetan la preferencia de movimiento reducido.

## Probar en tu computadora

Instalá [Node.js](https://nodejs.org/) 20 o superior y abrí una terminal en esta carpeta:

```sh
npm start
```

Abrí **http://localhost:5173**. No hace falta instalar dependencias para usar, compilar o probar el sorteo con Node. Abrir `index.html` con doble clic no funciona: los módulos y el cifrado requieren un servidor local o HTTPS.

Los enlaces de `localhost` son para probar en tu computadora. Para enviarlos a otras personas, publicá la web y hacé el sorteo desde su dirección pública.

## Subir a GitHub y publicar en Netlify

1. Creá un repositorio en GitHub y subí el contenido de esta carpeta. `index.html`, `package.json` y `netlify.toml` deben quedar en la raíz del repositorio.
2. En Netlify, importá ese repositorio desde GitHub.
3. El archivo `netlify.toml` configura la compilación con **`npm run build`** y la carpeta de publicación **`dist`**. No necesitás variables de entorno, base de datos ni claves de servicios.
4. Publicá y abrí la dirección HTTPS de tu sitio, por ejemplo `https://tu-sorteo.netlify.app`.
5. **Hacé el sorteo desde esa dirección**. Después, usá “WhatsApp” o “Copiar enlace” junto al nombre de cada participante.

También podés ejecutar `npm run build` y subir la carpeta `dist` con el despliegue manual de Netlify. En esa modalidad, los encabezados de seguridad de `netlify.toml` requieren importación por Git; el sitio y sus enlaces funcionan de igual manera.

Si querés subir desde Git en una terminal, reemplazá la URL por la de tu repositorio:

```sh
git init
git add .
git commit -m "Crear sorteo de Amigo Invisible Navidad 2026"
git branch -M main
git remote add origin https://github.com/TU-USUARIO/TU-REPOSITORIO.git
git push -u origin main
```

## Cómo usarlo

- Agregá entre 3 y 100 personas. Si dos comparten nombre, agregá el apellido o una inicial.
- Se aceptan nombres separados por comas, punto y coma o saltos de línea.
- Antes de sortear, podés ingresar el presupuesto por regalo en pesos enteros, entre $1 y $999.999.999, o dejarlo vacío para omitirlo. La elección se guarda en los enlaces personales, los mensajes de WhatsApp y la copia del sorteo. Para cambiarlo después de sortear, iniciá un nuevo sorteo; los enlaces anteriores conservan su importe original.
- Cada persona tiene exactamente una persona a quien regalarle y recibe exactamente un regalo. No hay autosorteos, asignaciones repetidas ni parejas recíprocas: si A le regala a B, B no le regala a A. Por eso, los nuevos sorteos requieren al menos 3 participantes.
- Cada fila muestra el nombre de **quien debe recibir ese enlace**, sin mostrar su amigo invisible en la pantalla de organización.
- Los enlaces tienen un formato compacto e incluyen una etiqueta con el nombre de quien debe recibirlos, por ejemplo `#regalo=sofia~v3.…`. El nombre de la persona a quien le regala y el presupuesto permanecen cifrados. Los enlaces antiguos siguen funcionando con su presupuesto original de $70.000 y, al recuperar un sorteo anterior, se generan enlaces compactos con las mismas asignaciones.
- WhatsApp abre un mensaje preparado: **vos elegís el contacto y enviás el mensaje**. No se envía automáticamente.
- Al terminar la carga de un enlace personal válido, un trineo con Papá Noel, un reno y una estela de estrellas cruza la pantalla. “¡Que empiece la magia!” permite repetirlo; respeta la pausa de animaciones y la preferencia de movimiento reducido.
- “Guardar copia del sorteo” descarga un JSON privado. Podés importarlo con “Recuperar una copia” desde la pantalla de armado, incluso después de publicar el sitio. Se conservan las mismas asignaciones y se adaptan los enlaces a la dirección actual.
- El navegador guarda el último sorteo de ese sitio. Si borrás los datos del navegador o cambiás de dispositivo, necesitás la copia para recuperarlo.
- Un nuevo sorteo mezcla las asignaciones al azar, aunque conserves los mismos nombres, y evita repetir exactamente el resultado anterior del mismo grupo en este navegador. Algunas asignaciones individuales pueden coincidir. **Los enlaces anteriores siguen funcionando**: avisá al grupo si ya los habías compartido.
- Las nuevas reglas se aplican a los sorteos nuevos. Los sorteos guardados y las copias anteriores se recuperan con sus resultados originales, aunque tengan parejas recíprocas o solo dos participantes.

## Privacidad y límites

Es una aplicación estática: no hay servidor de sorteos, cuentas, seguimiento ni servicios externos para almacenar nombres. Los recursos visuales están incluidos y no se cargan fuentes externas.

Cada enlace nuevo contiene el nombre de quien regala, el de quien recibe y el presupuesto, cifrados con AES-GCM de 256 bits. Incluye también una etiqueta visible del nombre de quien debe recibir el enlace; esa etiqueta es orientativa y no cambia el resultado cifrado. El resultado y su clave viajan en el fragmento `#regalo=…`, que el navegador no envía al servidor de alojamiento. La clave está en el propio enlace para permitir la apertura directa: **cualquier persona que tenga el enlace puede consultar ese resultado**. El cifrado no autentica al organizador ni impide que alguien con acceso al enlace cree otro resultado. El formato compacto conserva la clave aleatoria, el nonce y la etiqueta de autenticación completos; acorta la representación de los datos. Una URL formada solo por un nombre o un código corto requeriría almacenar los resultados en un servidor.

El organizador tiene los enlaces de todos y podría abrirlos. Esta web no oculta los resultados frente al organizador. Compartí cada enlace solo con su destinatario y guardá la copia JSON en privado. No se puede revocar un enlace enviado sin agregar un servidor. Mantené el dominio y los archivos del sitio disponibles para que los enlaces sigan funcionando.

## Verificar

```sh
npm test
npm run build
```

Las pruebas integradas comprueban asignaciones únicas, ausencia de autosorteos y de parejas recíprocas, mínimo de 3 participantes, nombres repetidos, cifrado y recuperación de copias anteriores. No requieren dependencias. Las pruebas opcionales de navegador usan Playwright:

```sh
npm install
npx playwright install chromium
npm run test:e2e
```

Si ya tenés Chrome instalado, podés usarlo sin descargar Chromium. En PowerShell:

```powershell
$env:PLAYWRIGHT_CHANNEL = 'chrome'
npm run test:e2e
```

## Archivos

- `index.html`: pantallas de organización y resultado personal.
- `styles.css`: diseño adaptable y animaciones.
- `app.js`: interacción, enlaces de WhatsApp y guardado local.
- `lib/draw.js`: sorteo aleatorio, cifrado de enlaces y copias.
- `lib/confetti.js`: papelitos y control de movimiento.
- `lib/celebration.js`: vuelo del trineo y estrellas al celebrar.
- `assets/`: ilustración e ícono SVG locales.
- `netlify.toml`: configuración de publicación y encabezados.

El presupuesto se configura desde la pantalla de armado. Para cambiar el título o año, actualizá los textos de `index.html` y `app.js`. El formato de los enlaces y las copias valida la edición 2026 en `lib/draw.js`: cambiarla invalida los enlaces de la edición anterior.
