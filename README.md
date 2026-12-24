<div align="center">

# Correspondencia de Santa

**Una aldea navideña en 3D donde cada carta viaja al Polo Norte y vuelve convertida en postal.**

[![Despliegue](https://github.com/codediaz/correspondencia-de-santa/actions/workflows/deploy.yml/badge.svg)](https://github.com/codediaz/correspondencia-de-santa/actions/workflows/deploy.yml)
[![Licencia MIT](https://img.shields.io/badge/licencia-MIT-blue)](LICENSE)

[**Abrir la aplicación**](https://correspondencia-de-santa-713691122111.us-central1.run.app) · [Arquitectura](#arquitectura) · [Ejecución local](#ejecución-local) · [API](#api)

<img src="docs/portada.jpg" alt="Correo de Medianoche en escritorio y en móvil: la aldea voxel de Santa bajo la aurora" width="900">

<br><br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/tecnologias-oscuro.svg">
  <img src="docs/tecnologias-claro.svg" alt="Next.js 16, React 19, TypeScript, Three.js, Tailwind CSS, Cloud Run, Firebase, Gemini y Docker" width="820">
</picture>

</div>

## La experiencia

- **Explora la aldea.** Gira la cámara, acércate al taller y toca la torre del reloj, el tren o el oso polar.
- **Escribe la carta.** Usa la máquina de escribir, marca tu origen en el globo y elige quién la llevará.
- **Recibe la postal.** Santa responde en español o en inglés de Estados Unidos. Puedes guardarla como imagen o PDF.
- **Visita el buzón.** Abre las cartas recientes y lee sus respuestas.

<p align="center">
  <img src="docs/movil.jpg" alt="Recorrido en el móvil: la aldea, el globo con el origen, la carta y la postal de Santa" width="900">
</p>

El 25 de diciembre, Santa se asoma sobre el planeta y las cartas llegan volando desde cada ciudad. Puedes ver la escena cualquier día con [`/es?navidad=1`](https://correspondencia-de-santa-713691122111.us-central1.run.app/es?navidad=1).

<p align="center">
  <img src="docs/navidad.jpg" alt="Escena de Navidad en escritorio y móvil: Santa sobre el globo recibe cartas de distintas ciudades" width="900">
</p>

> [!IMPORTANT]
> **El buzón es público.** Durante 30 días cualquier visitante puede ver el nombre, la ciudad, la carta y la respuesta. Usa un apodo y no incluyas datos personales: los filtros no los detectan todos.

## Estado del proyecto

- **Release 1 · disponible.** Aldea 3D, cartas en español e inglés, respuestas con Gemini, postales descargables y buzón público.
- **Release 2 · próximamente.** La voz de Santa: leerá en voz alta la respuesta de cada postal.

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/arquitectura-oscuro.svg">
  <img src="docs/arquitectura-claro.svg" alt="GitHub Actions despliega en Cloud Run mediante Cloud Build y Artifact Registry. Cloud Run atiende al navegador, consulta Gemini, guarda en Cloud Firestore y recibe la clave desde Secret Manager. Text-to-Speech y Cloud Storage son opcionales.">
</picture>

**Recorrido de una carta**

1. El navegador envía la carta. Cloud Run valida el origen, el tamaño, los campos y la frecuencia de envío.
2. Una transacción de Firestore reserva un lugar en la cuota diaria.
3. Gemini clasifica la carta, corrige la escritura y redacta la respuesta en una sola llamada.
4. Los filtros propios revisan el resultado. Solo las cartas aprobadas se guardan en Firestore.
5. El navegador recibe la respuesta y muestra la postal.

Si Gemini falla o la cuota se agota, Santa responde con una plantilla y la carta no se publica. Si el texto sugiere que alguien puede estar en peligro, la carta no se envía a Gemini ni se guarda, y se muestra una respuesta de apoyo.

### Servicios

| | Servicio | Función |
| :-: | --- | --- |
| <img src="docs/logos/cloud-run.svg" width="28" alt=""> | **Cloud Run** | Sirve la interfaz y la API de Next.js en un solo contenedor. |
| <img src="docs/logos/firebase.svg" width="28" alt=""> | **Cloud Firestore (Firebase)** | Guarda las cartas aprobadas y la cuota diaria. Solo accede el servidor. |
| <img src="docs/logos/gemini.svg" width="28" alt=""> | **Gemini API** | Modera las cartas y redacta las respuestas. |
| <img src="docs/logos/secret-manager.svg" width="28" alt=""> | **Secret Manager** | Entrega `GEMINI_API_KEY` al contenedor. |
| <img src="docs/logos/github-actions.svg" width="28" alt=""> | **GitHub Actions** | Valida el proyecto e inicia el despliegue. |
| <img src="docs/logos/cloud-build.svg" width="28" alt=""> | **Cloud Build** | Construye la imagen a partir del `Dockerfile`. |
| <img src="docs/logos/artifact-registry.svg" width="28" alt=""> | **Artifact Registry** | Almacena la imagen que ejecuta Cloud Run. |
| <img src="docs/logos/text-to-speech.svg" width="28" alt=""> | **Text-to-Speech** · opcional | Genera la voz de la postal. |
| <img src="docs/logos/cloud-storage.svg" width="28" alt=""> | **Cloud Storage** · opcional | Conserva los MP3 generados. |

### Seguridad y límites

- **Acceso a datos.** El servidor usa la cuenta de servicio de Cloud Run. El navegador nunca se conecta a Firestore.
- **Envíos rápidos.** Se admiten 3 cartas por red cada 5 minutos en cada instancia.
- **Cuota diaria.** Por defecto, 100 cartas en total y 10 por red. Con Gemini activo, el 24 y 25 de diciembre (UTC) se multiplican por 30 y por 6.
- **Privacidad de la red.** El contador diario guarda un hash con sal diaria, no la dirección IP.
- **Navegador.** La aplicación define una Content-Security-Policy y restringe permisos como la cámara y el micrófono.

## Ejecución local

Necesitas Node.js 22, npm y un navegador con WebGL 2.

```bash
git clone https://github.com/codediaz/correspondencia-de-santa.git
cd correspondencia-de-santa
npm ci
npm run dev
```

Abre [localhost:3000](http://localhost:3000). Sin configurar nada, las cartas se guardan en memoria y las respuestas salen de 50 plantillas por idioma, así que no hacen falta claves ni base de datos. Este modo solo modera con un filtro de palabras: no lo expongas a usuarios reales.

<details>
<summary>Acceso desde Windows con WSL</summary>

Si `localhost` no responde, ejecuta `npm run dev -- -H 0.0.0.0` en una red de confianza. Obtén la IP con `hostname -I` y abre `http://<IP_DE_WSL>:3000`.

</details>

### Comandos

| Comando | Función |
| --- | --- |
| `npm run dev` | Inicia el servidor de desarrollo. |
| `npm run lint` | Revisa el código con ESLint. |
| `npm test` | Ejecuta las pruebas. |
| `npx tsc --noEmit` | Comprueba los tipos. |
| `npm run build` | Compila para producción. |

### Docker

```bash
docker build -t correspondencia-de-santa .
docker run --rm -p 127.0.0.1:8080:8080 correspondencia-de-santa
```

La aplicación queda disponible en [localhost:8080](http://localhost:8080).

## Configuración

Todas las variables son opcionales en local. [`.env.example`](.env.example) sirve como plantilla.

| Variable | Valor por defecto | Uso |
| --- | --- | --- |
| `SANTA_STORAGE` | `memory` | `firestore` conserva las cartas en la nube. |
| `GOOGLE_CLOUD_PROJECT` | — | Proyecto de Google Cloud. Obligatorio con Firestore. |
| `SANTA_TEXT` | `local` | `gemini` activa la moderación y las respuestas con IA. |
| `GEMINI_API_KEY` | — | Clave de Gemini. En producción llega desde Secret Manager. |
| `GEMINI_MODEL` | `gemini-3.5-flash-lite` | Modelo que atiende las cartas. |
| `SANTA_DAILY_LIMIT` | `100` | Cartas por día en total, de 0 a 125. |
| `SANTA_NETWORK_LIMIT` | `10` | Cartas por día y red, de 1 a 125. |
| `SANTA_VOICE` | `off` | `on` activa la lectura en voz alta. |
| `SANTA_BUCKET` | — | Bucket para los MP3. Obligatorio con voz y Firestore. |
| `SANTA_VOICE_ES` · `SANTA_VOICE_EN` | `es-US-Standard-B` · `en-US-Standard-D` | Voces Standard de Text-to-Speech. |
| `NEXT_PUBLIC_SITE_URL` | URL de Cloud Run | URL base de las vistas previas al compartir. Se lee al compilar. |

## Despliegue

Cada push a `main` ejecuta [`deploy.yml`](.github/workflows/deploy.yml): lint, pruebas, compilación y publicación en Cloud Run. Los cambios que solo afectan a archivos Markdown o a `docs/` no despliegan. También puedes iniciarlo a mano desde la pestaña **Actions**.

El repositorio necesita el secreto `GCP_SA_KEY`. La variable de Actions `NEXT_PUBLIC_SITE_URL` es opcional.

Las cartas dejan de mostrarse a los 30 días. Para borrarlas de Firestore, ejecuta [`infra/limpiar.mjs`](infra/limpiar.mjs) de forma periódica, por ejemplo con Cloud Run Jobs. [`infra/lifecycle.json`](infra/lifecycle.json) contiene la regla equivalente para los MP3.

## API

| Método y ruta | Función |
| --- | --- |
| `POST /api/carta` | Recibe una carta y devuelve la respuesta de Santa. |
| `GET /api/carta` | Devuelve hasta 200 cartas recientes. |
| `GET /api/cartas/mapa` | Devuelve hasta 40 cartas con el formato del globo. |
| `POST /api/ubicacion` | Convierte coordenadas en una ciudad, sin guardarlas. |
| `POST /api/carta/voz` | Devuelve el MP3 de una postal si la voz está activa. |

```json
{
  "nombre": "Luna",
  "pais": "EC",
  "ciudad": "Quito",
  "lat": -0.18,
  "lng": -78.47,
  "mensaje": "Querido Santa, este año quiero aprender a tocar la guitarra.",
  "mensajero": "Rodolfo"
}
```

El nombre admite hasta 40 caracteres, la ciudad 30 y el mensaje 500. Para recibir los eventos a medida que ocurren, envía `Accept: application/x-ndjson`.

## Estructura del código

| Módulo | Responsabilidad |
| --- | --- |
| [`src/app/[lang]/page.tsx`](src/app/%5Blang%5D/page.tsx) | Guía, formulario, envío y exportación de postales. |
| [`src/app/api/`](src/app/api) | Rutas de la API. |
| [`src/components/taller-voxel.ts`](src/components/taller-voxel.ts) | Escena 3D, cámara, personajes e interacciones. |
| [`src/lib/buzon.ts`](src/lib/buzon.ts) | Almacenamiento y cuotas. |
| [`src/lib/gemini.ts`](src/lib/gemini.ts) | Clasificación y respuesta con IA. |
| [`src/lib/seguridad.ts`](src/lib/seguridad.ts) | Validación, moderación y límite de envíos. |
| [`src/lib/santa.ts`](src/lib/santa.ts) | Plantillas de respuesta. |
| [`src/lib/audio-polar.ts`](src/lib/audio-polar.ts) | Música, efectos y saludos. |
| [`src/lib/locale.ts`](src/lib/locale.ts) | Selección de idioma y traducciones. |
| [`tests/`](tests) | Pruebas automatizadas. |

<details>
<summary>Parámetros para probar la escena</summary>

La luz de la aldea y la Torre del Reloj siguen la hora local. Estos parámetros funcionan en `/es` y `/en-US`:

| Parámetro | Efecto |
| --- | --- |
| `?navidad=1` | Muestra la escena de Navidad cualquier día. |
| `?navidad=1&proyeccion=1` | La muestra sin botones, para proyectarla. |
| `?hora=14` | Fija la luz a una hora, de 0 a 23. |
| `?medianoche=1` | Arranca el reloj a las 23:59:55. |
| `?medianoche=1&duracion=60` | Mantiene el telón cerrado de 8 a 60 segundos. |
| `?ahora=2026-12-24T20:30:00` | Simula una fecha y hora. |

</details>

## Créditos

- **Saludos en español:** [Risa de Santa](https://freesound.org/people/sovy/sounds/172302/) y [Feliz Navidad](https://freesound.org/people/sovy/sounds/172301/), de sovy ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).
- **Saludo en inglés:** [SantaClaus_HoHoHo.wav](https://freesound.org/people/Bollenator/sounds/325180/), de Bollenator ([CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)).
- **Países y ciudades:** coordenadas de [Google DSPL](https://github.com/google/dspl/blob/master/samples/google/canonical/countries.csv) y una selección de [GeoNames cities15000](https://download.geonames.org/export/dump/) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)), redondeadas y agrupadas por país.
- **Mapa:** adaptado de [Natural Earth 1:110m](https://www.naturalearthdata.com/downloads/110m-physical-vectors/110m-land/).
- **Banderas:** [flag-icons](https://github.com/lipis/flag-icons) (MIT). `npm run banderas` las copia automáticamente antes de `dev`, `build` y `test`.
- **Logos de la documentación:** iconos de Google Cloud (Apache 2.0), [SVG Logos](https://github.com/gilbarbara/logos) (CC0), [Devicon](https://github.com/devicons/devicon) (MIT) y [Simple Icons](https://github.com/simple-icons/simple-icons) (CC0). Las marcas pertenecen a sus titulares y su uso no implica respaldo.

## Licencia

© 2026 **Sergio Díaz**. Distribuido bajo la [licencia MIT](LICENSE). Las dependencias y los recursos de terceros conservan sus propias licencias.
