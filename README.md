# 🎅 Correspondencia de Santa

**Una aldea navideña en 3D donde cada carta a Santa recibe una postal.**

Explora el Polo Norte, escribe en una máquina de escribir y elige quién llevará tu carta al taller. Puedes seguir el viaje del mensajero y guardar la respuesta de Santa como imagen o PDF.

La experiencia está disponible en **español** y **inglés de Estados Unidos**.

## 🎄 Recorrido

- **Explora la aldea.** Gira la cámara, acércate al taller y toca la torre del reloj, el tren o el oso polar para descubrir sus animaciones y sonidos.
- **Escribe la carta.** Empieza con una hoja en blanco o elige una sugerencia. El muñeco de nieve, el duende y Rodolfo tienen su propia estampilla.
- **Recibe la postal.** Santa abre la carta y saluda en el idioma elegido. La postal reúne el mensaje original, la respuesta y el matasellos del Polo Norte.
- **Vuelve al buzón.** Desde las cartas recientes puedes abrir los sobres y consultar las respuestas.

> 🛡️ **Privacidad durante las pruebas.** Usa un apodo, una ciudad ficticia y un mensaje de ejemplo. Esta versión separa el buzón por navegador mediante una cookie. Quien comparte el perfil del navegador puede abrir las mismas cartas. El despliegue anterior conserva su comportamiento hasta que se actualice.

## 💻 Ejecución local

Necesitas Node.js 22, npm y un navegador con WebGL 2 para explorar la aldea. Desde la raíz del repositorio, instala las versiones fijadas en `package-lock.json` e inicia el servidor de desarrollo.

```bash
npm ci
npm run dev
```

Abre [localhost:3000](http://localhost:3000). La página inicial usa la preferencia de idioma guardada o la del navegador. También puedes entrar directamente en [Español](http://localhost:3000/es) o [English](http://localhost:3000/en-US).

El servidor genera las respuestas mediante plantillas locales. Puedes probar el recorrido completo sin claves de API ni una base de datos externa.

<details>
<summary>Acceso desde Windows si ejecutas el proyecto en WSL</summary>

Si el navegador de Windows no alcanza el servidor por `localhost`, inicia Next.js con `npm run dev -- -H 0.0.0.0` en una red de confianza. Ejecuta `hostname -I` en WSL y abre `http://<IP_DE_WSL>:3000` desde Windows.

</details>

## 🐳 Comprobaciones y ejecución con Docker

| Comando | Función |
| --- | --- |
| `npm run lint` | Revisa el código con ESLint. |
| `npx tsc --noEmit` | Comprueba los tipos de TypeScript. |
| `npm run build` | Compila la aplicación para producción. |

El Dockerfile genera una imagen independiente de Next.js. Para evaluarla localmente en el puerto 8080, ejecuta los siguientes comandos y abre [localhost:8080](http://localhost:8080).

```bash
docker build -t correspondencia-de-santa .
docker run --rm -p 127.0.0.1:8080:8080 correspondencia-de-santa
```

La variable opcional `NEXT_PUBLIC_SITE_URL` define la URL base de las vistas previas al compartir enlaces. Next.js la lee al compilar. Si se omite, el proyecto usa la URL de Cloud Run configurada en el layout.

## 🏗️ Arquitectura

La aplicación utiliza Next.js 16, React 19 y TypeScript. Three.js dibuja la aldea con bloques voxel y texturas procedurales. Web Audio API coordina la música, los efectos y la voz de Santa.

| Componente | Responsabilidad |
| --- | --- |
| [Interfaz](src/app/%5Blang%5D/page.tsx) | Guía, formulario, envío y exportación de postales. |
| [Aldea](src/components/taller-voxel.ts) | Escena, cámara, personajes e interacciones. |
| [Audio](src/lib/audio-polar.ts) | Música, efectos y saludos en ambos idiomas. |
| [Idiomas](src/lib/locale.ts) | Selección de idioma y traducción de la interfaz. |
| [Buzón](src/app/api/carta/route.ts) | Recepción de cartas y consulta del historial reciente. |
| [Validación](src/lib/seguridad.ts) | Esquema Zod, moderación básica y límite de envíos. |
| [Respuestas](src/lib/santa.ts) | Plantillas de Santa en español e inglés. |

### 📬 Datos y límites

El formulario admite hasta 20 caracteres para el nombre, 30 para la ciudad y 500 para la carta. El servidor limita los envíos a 3 por IP cada 5 minutos por instancia. Cada navegador ve hasta 30 cartas propias de los últimos 30 días.

El modo local guarda las cartas en memoria y lee la postal con una voz instalada en el dispositivo. La configuración de Google Cloud añade Firestore, voz Standard en MP3, almacenamiento privado y cupo diario compartido. Consulta el [plan y handoff de Cloud Run](PLAN-CLOUD-RUN.md) para probar, desplegar y configurar la limpieza. Los filtros de texto no detectan todos los datos personales.

## 🤝 Autoría y licencia

© 2026 **Sergio Díaz**. Correspondencia de Santa se distribuye bajo la [licencia MIT](LICENSE).

Puedes usar, modificar y distribuir el software, incluso con fines comerciales. Incluye el aviso de copyright y el texto de la licencia en todas las copias o partes sustanciales del software.

### 🎵 Créditos de audio

Los saludos se editaron a partir de grabaciones publicadas en Freesound bajo [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

- **Español** — [Risa de Santa](https://freesound.org/people/sovy/sounds/172302/) y [Feliz Navidad](https://freesound.org/people/sovy/sounds/172301/), de sovy.
- **Inglés** — [SantaClaus_HoHoHo.wav](https://freesound.org/people/Bollenator/sounds/325180/), de Bollenator.

Las dependencias y los demás recursos de terceros conservan sus respectivas licencias.
