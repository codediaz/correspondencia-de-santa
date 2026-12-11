# SPEC: La Correspondencia de Santa

## Objetivo
**La Correspondencia de Santa** es una aplicación web interactiva con temática navideña que permite a los usuarios escribir y enviar su carta a Santa Claus desde cualquier ciudad, recibir una respuesta inmediata en formato de postal del Polo Norte y consultar las cartas enviadas recientemente. La aplicación está preparada para ejecutarse tanto en desarrollo local como en contenedores de producción en **Google Cloud Run**.

---

## Stack técnico
- **Framework:** Next.js 16 (App Router) con `output: "standalone"`
- **Lenguaje:** TypeScript
- **Estilos:** Tailwind CSS (paleta en rojo oscuro, verde pino y dorado, sobre fondo tipo papel de carta antiguo con alto contraste)
- **Runtime / Contenedor:** Node.js 22 (Alpine) en Docker multi-etapa
- **Despliegue objetivo:** Google Cloud Run (puerto `8080`, `0.0.0.0`)

---

## Funcionalidades

### 1. Formulario de carta
- Ubicado en el panel izquierdo de la interfaz principal (`src/app/page.tsx`).
- Campos requeridos:
  - **Tu nombre**
  - **Tu ciudad**
  - **Tu carta para Santa** (con contador en vivo y límite máximo de **500 caracteres**)
- **Chips de sugerencias rápidas:** botones que permiten agregar frases navideñas predefinidas al texto de la carta con un clic.
- **Envío y estado de carga:** al pulsar *"Enviar carta al Polo Norte"*, muestra el estado *"Los elfos están entregando tu carta..."* mientras realiza la petición `POST /api/carta`.

### 2. Postal de Santa
- Ubicada en la pestaña **Postal de Santa** del panel derecho.
- Presenta la respuesta generada por `generarRespuesta({ nombre, ciudad, carta })` en un formato visual de postal aérea del Polo Norte, con sello, destinatario, mensaje cálido y matasellos con fecha y hora.

### 3. Cartas recientes
- Ubicada en la pestaña **Cartas recientes** del panel derecho.
- Consulta `GET /api/carta` para listar las cartas enviadas recientemente (hasta 30 en memoria), mostrando remitente, ciudad, extracto de la carta y un botón para abrir su postal correspondiente.

---

## Estructura de archivos
```text
.
├── .dockerignore              # Exclusiones para la imagen Docker
├── .gcloudignore              # Exclusiones para despliegues en Google Cloud
├── .gitignore                 # Exclusiones de Git (incluye .env*)
├── Dockerfile                 # Build multi-etapa para Cloud Run (0.0.0.0:8080)
├── next.config.ts             # Configuración de Next.js (output: "standalone")
├── package.json               # Dependencias y scripts
├── SPEC.md                    # Especificación técnica del proyecto
└── src/
    ├── app/
    │   ├── api/
    │   │   └── carta/
    │   │       └── route.ts   # Endpoints POST y GET /api/carta
    │   ├── globals.css        # Estilos globales y Tailwind CSS
    │   ├── layout.tsx         # Layout raíz y metadatos en español
    │   └── page.tsx           # Interfaz principal en dos paneles
    └── lib/
        └── santa.ts           # Tipos y función generarRespuesta()
```

---

## Cómo correr en local

1. Instalar dependencias:
   ```bash
   npm install
   ```

2. Iniciar el servidor de desarrollo:
   ```bash
   npm run dev
   ```

3. Abrir [http://localhost:3000](http://localhost:3000) en el navegador.

Para probar el build de producción localmente:
```bash
npm run build
npm run start
```

---

## Cómo desplegar en Cloud Run

El proyecto incluye `output: "standalone"` en `next.config.ts` y un `Dockerfile` listo para producción que expone el puerto `8080` en `0.0.0.0`.

1. Autenticarse y seleccionar el proyecto en Google Cloud:
   ```bash
   gcloud auth login
   gcloud config set project TU_PROYECTO_ID
   ```

2. Desplegar directamente desde el código fuente:
   ```bash
   gcloud run deploy correspondecia-de-santa \
     --source . \
     --platform managed \
     --region us-central1 \
     --allow-unauthenticated \
     --port 8080
   ```

---

## Decisiones tomadas
- **Respuestas prediseñadas sin IA:** `generarRespuesta` en `src/lib/santa.ts` utiliza plantillas cálidas y festivas en español que personalizan el nombre, la ciudad y mencionan a los elfos, a Rodolfo o al trineo. Se aisló en una función pura para poder sustituirla por un modelo de IA sin cambiar la API ni el frontend.
- **Almacenamiento en memoria:** `src/app/api/carta/route.ts` guarda las cartas recientes en un arreglo en memoria del servidor (máximo 30 registros) para evitar dependencias externas en esta primera versión.
- **Validación en servidor y cliente:** se valida que los tres campos no estén vacíos y que la carta no supere los 500 caracteres tanto en el formulario como en el endpoint `POST /api/carta`.

---

## Pendientes
- **Conectar un modelo de IA:** reemplazar la lógica de plantillas en `generarRespuesta` (`src/lib/santa.ts`) por una llamada a un modelo de IA (por ejemplo, Gemini) para generar respuestas únicas y contextuales.
- **Persistencia permanente:** migrar el almacenamiento en memoria de `src/app/api/carta/route.ts` a una base de datos (como Cloud Firestore, Cloud SQL o PostgreSQL) para conservar las cartas entre reinicios o réplicas de Cloud Run.
