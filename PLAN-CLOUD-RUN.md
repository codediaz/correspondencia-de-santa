# Correo de Medianoche · Plan y handoff de Google Cloud

**12 de diciembre de 2026 · Implementado y probado en el repositorio. Pendiente de activar en Google Cloud.**

El servicio detectado es `correspondencia-santa` en `us-central1`. Solo se consultó el inventario. No se crearon recursos ni se modificaron las credenciales, la facturación o el tráfico de producción. La versión pública anterior puede seguir exponiendo las cartas a otros visitantes. Para probar esta versión usa datos ficticios y adultos del equipo.

## Guía rápida de texto y voz

**Revisión local del 13 de diciembre de 2026.** En el `.env` revisado figura `GEMINI_MODEL=gemini-3.5-flash-lite`, pero falta `SANTA_TEXT`. Por eso Santa usa una plantilla. Puede mencionar tu nombre y ciudad sin interpretar los deseos de tu carta. El modelo elegido solo se consulta cuando se activa Gemini.

| Pregunta | Cómo funciona |
|---|---|
| ¿Quién escribe? | Con `SANTA_TEXT=local` o sin esa variable, se elige una plantilla. En pruebas privadas con adultos y cartas ficticias, `SANTA_TEXT=gemini` y una clave válida permiten que Gemini redacte la respuesta. |
| ¿Quién lee en voz alta? | En memoria, una voz instalada en el dispositivo. Con `SANTA_STORAGE=firestore` y los servicios configurados, Cloud Text-to-Speech genera el MP3. Si falla, se intenta la lectura del dispositivo. |
| ¿Qué significó el error 429 anterior? | Se agotó la cuota diaria de Gemini TTS. Ese error afectó a la voz. El cambio a plantillas fue una decisión separada por las restricciones de edad descritas más abajo. |
| ¿Cómo sé qué ocurrió con una carta? | En el navegador, abre Herramientas de desarrollador → Red → `POST /api/carta` → Respuesta. En el flujo de la aplicación, `delta` indica fragmentos de Gemini y `local` indica una plantilla. Si aparecen ambos, prevalece la plantilla. Si se interrumpe la solicitud, el navegador también puede generar su propio respaldo. |

[`.env.example`](.env.example) es una referencia. Para probar cambios locales, revisa las variables del servidor, reinícialo y envía una carta nueva. Reabrir una postal reproduce el texto guardado. Cloud Run tiene su propia configuración y no cambia al editar el archivo local.

## Pendiente prioritario · Recuperar la voz de Santa

**13 de diciembre de 2026.** La referencia de calidad es la lectura que se consiguió con `gemini-2.5-flash-preview-tts` y la voz `Charon`. Según quien probó la aplicación, tardaba en empezar, pero sonaba como si el propio Santa leyera la carta. Vale la pena aceptar algo de espera para conservar esa naturalidad. Se retiraron `GEMINI_TTS_MODEL` y `GEMINI_VOICE` del entorno local. Quedan aquí como referencia histórica.

- [ ] Buscar una voz masculina de 65 a 75 años, grave, cálida, ligeramente ronca y alegre. Debe sonar cercana, con una sonrisa en el saludo, pausas naturales y una despedida tierna.
- [ ] Comparar alternativas gratuitas o de bajo coste con la misma postal ficticia. Escuchar la lectura completa en español e inglés, comprobar que mantiene el personaje y registrar el tiempo hasta la primera palabra. Validar el resultado de oído con el responsable del proyecto.
- [ ] Preparar el audio durante el sellado y la caminata. Respetar la apertura del sobre y evitar que un temporizador corte una buena interpretación para sustituirla por una voz genérica. Comprobar que el proveedor admite el público previsto antes de publicar.

## Objetivo y estado

Ofrecer postales gratuitas con voz, conservarlas hasta 30 días y evitar una nueva síntesis al volver a escucharlas. El plan busca mantenerse dentro de las cuotas gratuitas. No hay garantía de coste cero.

| Entrega | Estado | Dónde continuar |
|---|---|---|
| Sello, caminata, apertura y reproducción en orden | Verificado localmente en Chromium | `src/app/[lang]/page.tsx` |
| Texto en español e inglés, plantillas y Gemini 3.5 Flash Lite opcional | Implementado | `src/lib/santa.ts`, `src/app/api/carta/route.ts` |
| Buzón privado por sesión y contador transaccional | Implementado, Firestore simulado | `src/lib/buzon.ts` |
| Voz masculina Standard en español e inglés y caché privada MP3 | Implementado, proveedores simulados | `src/lib/voz-cloud.ts`, `src/app/api/carta/voz/route.ts` |
| Reproducción y lectura con voces del dispositivo | Integrado | `src/lib/voz-postal.ts` |
| Caducidad, limpieza diaria y política de objetos | Código listo, falta programar | `infra/limpiar.mjs`, `infra/lifecycle.json` |
| Recursos, pruebas con voz real, costes y despliegue | Pendientes | Lista de aceptación al final |

### Decisiones que debe conocer el siguiente equipo

- La versión anterior agotó las 10 solicitudes diarias de Gemini TTS de esa cuenta y sustituía la voz al vencer el plazo. Esta versión utiliza Cloud Text-to-Speech Standard. Los parámetros iniciales son tono −4 y velocidad 0,88. Falta escuchar el resultado. Una voz Standard no asegura la ronquera de Charon.
- Sin configuración se usan plantillas, la voz instalada del dispositivo y memoria del proceso. El navegador lee la respuesta completa al abrir la postal. Si falta una voz local del idioma solicitado, se muestra un aviso. La bocina del encabezado permite detener o repetir la lectura. El navegador conserva en memoria hasta cuatro resultados de audio por página. Una repetición usa el PCM decodificado o la voz local y evita otra petición al servidor. Al recargar la página se pierde esta caché. Las variables antiguas `GEMINI_TTS_MODEL` y `GEMINI_VOICE` ya no intervienen.
- El texto de Gemini requiere `SANTA_TEXT=gemini` y `GEMINI_API_KEY`. Mantener `SANTA_TEXT=local` en la aldea infantil. Las [condiciones de Gemini API](https://ai.google.dev/gemini-api/terms) restringen el uso en aplicaciones dirigidas a menores de 18 años o que probablemente utilicen menores. Reservar Gemini para un entorno privado apto, con adultos y ejemplos ficticios. Revisar por separado las condiciones de Cloud TTS y la privacidad infantil antes de abrir el servicio.
- El navegador envía la carta mientras se anima el sello. El plazo de 2,8 s limita la solicitud de texto y persistencia. La postal espera la recepción del mensajero y la voz espera la apertura del sobre. Un arranque frío o una desconexión pueden dejar una postal solo descargable. Comprobar el historial antes de reenviar.
- El servidor usa una cookie aleatoria `HttpOnly`, `SameSite=Strict`, `Secure` en producción, de 30 días renovables con cada envío. Guarda su hash, sin publicar un índice global de remitentes. El perfil compartido comparte el historial. Borrar la cookie pierde el acceso, pero no borra los datos del servidor. No hay sincronización entre dispositivos, recuperación de cuenta ni migración del muro anterior.
- `GET /api/carta` devuelve hasta 30 cartas propias vigentes. Firestore usa `buzonesSanta/{hash}/cartasSanta/{uuid}` con `postal`, `vence` y la marca `solicitada`. Incluye nombre, ciudad, carta, idioma, respuesta y fecha. Los textos se guardan sin cifrado adicional de aplicación. Los filtros no sustituyen un proceso de consentimiento, acceso y eliminación.
- `POST /api/carta/voz` acepta solo `{"id":"uuid"}`. Lee la respuesta validada de la sesión y manda ese texto a Cloud TTS. Una transacción marca el intento antes de sintetizar. Solo se inicia la síntesis el día UTC del envío. Las siguientes aperturas recuperan `postales/{uuid}.mp3` mediante el servidor. No hay URL pública. Un segundo lector que llegue antes de terminar la subida puede escuchar la voz del dispositivo.
- El límite es un intento de voz por carta, incluso si falla el proveedor. Un 429 de TTS conserva su estado. Si falla la subida, se entrega el MP3 una vez. Si falta el audio, el dispositivo lee el texto completo. El tope evita reintentos facturables y puede dejar una postal sin lectura personalizada.
- La moderación, una cuota agotada o un fallo del contador permiten obtener una postal local sin guardar y sin llamar a TTS. La interfaz invita a descargarla. El límite adicional de tres envíos por IP cada cinco minutos sigue siendo por instancia. La memoria local conserva como máximo 300 registros por proceso y se pierde al reiniciar.

## Costes y límites

| Control | Valor inicial |
|---|---|
| Cartas con reserva por día UTC | 100 entre todas las instancias usando la misma base, documento `cuotasSanta/diaria` |
| Configuración | `SANTA_DAILY_LIMIT` acepta de 0 a 125. Un valor inválido cierra el cupo |
| Techo teórico de TTS a 100 por día | 100 × 31 × 900 = 2.790.000 unidades de texto en 31 días |
| Audio ilustrativo a 160 KB por MP3 | 3.000 × 160 KB ≈ 480 MB. Medir el tamaño real del MP3 |
| Vencimiento | La API oculta cada carta a los 30 días. La limpieza física es posterior y asíncrona |

La [tarifa de voces Standard](https://cloud.google.com/text-to-speech/pricing) incluye hasta 4 millones de caracteres mensuales según las condiciones aplicables. El tope de la aplicación usa longitud UTF-16 y no mide la factura. En [Cloud Storage](https://cloud.google.com/storage/pricing) la franquicia elegible en us-central1 incluye 5 GB-mes, 5.000 operaciones A y 50.000 B. Las repeticiones generan lecturas y salida de red. Las cuotas se comparten con otros consumos de la cuenta o proyecto.

Revisar [Firestore](https://cloud.google.com/firestore/pricing), [Cloud Run](https://cloud.google.com/run/pricing), [Cloud Scheduler](https://cloud.google.com/scheduler/pricing), Cloud Build, Artifact Registry, registros y transferencia. Los borrados TTL de Firestore quedan fuera de su cuota gratuita. Se incluye un trabajo diario con borrados normales. El trabajo también consume recursos. Los límites de la aplicación no cubren lecturas repetidas, tráfico malicioso ni costes de infraestructura. Crear alertas de presupuesto y revisar cuotas en la consola. Las alertas no cortan el gasto.

## Reproducir sin gastar cuota

Con Node.js 22 o posterior, en una copia de trabajo sin claves reales, usar los valores de [`.env.example`](.env.example).

```bash
npm ci
npm test
npm run lint
npx tsc --noEmit
npm run build
npm run dev
```

Abrir `/es` y `/en-US`. Enviar una carta ficticia y comprobar que se lee el texto después de abrirse la postal. Abrir otra sesión de incógnito y verificar un buzón vacío. La prueba de persistencia entre instancias requiere Firestore.

## Despliegue futuro en un entorno de pruebas

Los comandos siguientes son una guía para una ejecución posterior autorizada. Usar un proyecto de pruebas separado y con facturación revisada. No apuntar la primera prueba al servicio público. Ejecutar desde la raíz con una identidad autorizada para crear recursos y asignar las cuentas de servicio. Revisar recursos existentes antes de crear nada. El nombre del bucket debe ser único.

### 1. Preparar la infraestructura privada

```bash
export PROJECT="ID_DEL_PROYECTO_DE_PRUEBAS"
export REGION="us-central1"
export SERVICE="santa-pruebas"
export BUCKET="${PROJECT}-santa-mp3"
export APP="santa-app@${PROJECT}.iam.gserviceaccount.com"
export CRON="santa-cron@${PROJECT}.iam.gserviceaccount.com"
export JOB="santa-limpieza"
export IMAGE="${REGION}-docker.pkg.dev/${PROJECT}/santa/web:prueba-1"

gcloud services enable run.googleapis.com cloudbuild.googleapis.com \
  artifactregistry.googleapis.com firestore.googleapis.com storage.googleapis.com \
  texttospeech.googleapis.com cloudscheduler.googleapis.com iam.googleapis.com --project="$PROJECT"

gcloud iam service-accounts create santa-app --project="$PROJECT"
gcloud iam service-accounts create santa-cron --project="$PROJECT"
gcloud firestore databases list --project="$PROJECT"
```

Si el proyecto nuevo carece de base predeterminada, crearla en modo nativo. Revisar primero la región porque no se cambia con un nuevo despliegue. Denegar acceso directo de clientes web o móviles a Firestore. La aplicación accede con la identidad de Cloud Run mediante ADC. No descargar claves JSON ni copiarlas al repositorio.

```bash
gcloud firestore databases create --database='(default)' --location="$REGION" \
  --type=firestore-native --project="$PROJECT"
gcloud storage buckets create "gs://$BUCKET" --project="$PROJECT" --location="$REGION" \
  --default-storage-class=STANDARD --uniform-bucket-level-access \
  --public-access-prevention --soft-delete-duration=0
gcloud storage buckets update "gs://$BUCKET" --lifecycle-file=infra/lifecycle.json --project="$PROJECT"

for ROLE in roles/datastore.user roles/serviceusage.serviceUsageConsumer; do
  gcloud projects add-iam-policy-binding "$PROJECT" --member="serviceAccount:$APP" --role="$ROLE"
done
for ROLE in roles/storage.objectCreator roles/storage.objectViewer; do
  gcloud storage buckets add-iam-policy-binding "gs://$BUCKET" --project="$PROJECT" \
    --member="serviceAccount:$APP" --role="$ROLE"
done
```

El bucket es nuevo y exclusivo de la aplicación. Desactivar la recuperación temporal hace permanente cada borrado. No aplicar esa opción ni sobrescribir políticas en un bucket compartido. Comprobar que no haya versionado ni retenciones incompatibles. La [regla de ciclo de vida](https://cloud.google.com/storage/docs/lifecycle) cuenta desde la creación del objeto.

En Firestore → Índices → Campo único, configurar `cartasSanta`, campo `vence`, ascendente para ámbito **grupo de colecciones**. Mantener los índices ascendente y descendente de colección para las consultas por buzón. Esperar a que estén listos. Si el trabajo devuelve un enlace de índice faltante, revisar la definición propuesta antes de crearla.

### 2. Construir y desplegar de forma privada

```bash
gcloud artifacts repositories create santa --repository-format=docker \
  --location="$REGION" --project="$PROJECT"
gcloud builds submit . --tag="$IMAGE" --project="$PROJECT"
gcloud run deploy "$SERVICE" --project="$PROJECT" --region="$REGION" \
  --image="$IMAGE" --service-account="$APP" --no-allow-unauthenticated \
  --min-instances=0 --max-instances=2 \
  --set-env-vars="GOOGLE_CLOUD_PROJECT=$PROJECT,SANTA_BUCKET=$BUCKET,SANTA_STORAGE=firestore,SANTA_TEXT=local,SANTA_DAILY_LIMIT=100,SANTA_VOICE_ES=es-US-Standard-B,SANTA_VOICE_EN=en-US-Standard-D"
```

La cuenta de compilación debe poder publicar en el repositorio. Para probar el servicio privado con un usuario autorizado, usar `gcloud run services proxy "$SERVICE" --region="$REGION" --project="$PROJECT"` y abrir localhost. El contenedor escucha en el puerto que proporciona Cloud Run. Mantener la cuenta de ejecución separada de la de compilación.

### 3. Activar la limpieza de cartas

La imagen incluye [el trabajo de limpieza](infra/limpiar.mjs). En el proyecto aislado se reutiliza la cuenta de aplicación. Al endurecer permisos, separar una cuenta para el trabajo con acceso solo a Firestore. El programador solo necesita invocarlo.

```bash
gcloud run jobs deploy "$JOB" --project="$PROJECT" --region="$REGION" \
  --image="$IMAGE" --command=node --args=infra/limpiar.mjs \
  --service-account="$APP" --set-env-vars="GOOGLE_CLOUD_PROJECT=$PROJECT" \
  --tasks=1 --max-retries=1
gcloud run jobs add-iam-policy-binding "$JOB" --region="$REGION" --project="$PROJECT" \
  --member="serviceAccount:$CRON" --role=roles/run.invoker
gcloud run jobs execute "$JOB" --region="$REGION" --project="$PROJECT" --wait
gcloud scheduler jobs create http santa-diario --location="$REGION" --project="$PROJECT" \
  --schedule="15 3 * * *" --time-zone=UTC --http-method=POST \
  --uri="https://run.googleapis.com/v2/projects/$PROJECT/locations/$REGION/jobs/$JOB:run" \
  --oauth-service-account-email="$CRON"
```

El trabajo elimina solo documentos con `vence <= ahora` en rutas de cartas válidas, en lotes de 250. Revisar la primera ejecución y configurar alertas si falla. Si el programador está detenido, la API sigue ocultando las cartas caducadas pero los registros permanecen en Firestore.

## Pruebas y pendientes del siguiente equipo

- [x] TypeScript, ESLint y compilación con Webpack. El build de Turbopack finalizó con código 0 y registró un aviso interno de un worker. Repetir en Cloud Build.
- [x] Siete pruebas en [tests/buzon.test.mjs](tests/buzon.test.mjs) cubren sesiones, validación, límites, voces, lectura de caché, 429, expiración y limpieza con servicios simulados, junto con la repetición de PCM sin otra descarga y el respaldo de voz local.
- [x] Chromium local con WebGL por software, formulario y servidor reales en memoria. El sello precedió al viaje, la voz siguió a la apertura y un segundo contexto obtuvo cero cartas frente a una propia.
- [ ] Validar permisos e índices en pruebas. Enviar dos cartas ficticias en idiomas distintos y escuchar las voces. Comparar con otras [voces Standard](https://cloud.google.com/text-to-speech/docs/list-voices-and-types) antes de decidir el tono.
- [ ] Comprobar con dos instancias que se conserva el buzón, que dos aperturas simultáneas reservan una sola síntesis y que las siguientes reproducen el mismo MP3. Medir latencia en frío frente al plazo de 2,8 s.
- [ ] Agotar un cupo pequeño en pruebas, comprobar el aviso de descarga y revisar facturación y operaciones reales. Probar iOS y Android.
- [ ] Verificar borrado de una carta ficticia vencida y revisar la política del bucket. Confirmar que ninguna ruta o registro expone datos a otra sesión.
- [ ] Antes de una publicación dirigida a menores, revisar condiciones, aviso de privacidad, consentimiento aplicable y mecanismo de eliminación anticipada. Hoy no existe una interfaz de borrado individual.
- [ ] Con autorización independiente, anotar la revisión y configuración anteriores, validar una revisión sin tráfico y promoverla gradualmente en `correspondencia-santa`. No reproducir comandos de creación sobre recursos existentes.

### Reversión

En el servicio de pruebas, volver a plantillas, memoria y lectura con el dispositivo con el siguiente comando. Esto crea una revisión y deja de consultar los buzones persistentes. No elimina datos existentes. Mantener la limpieza programada mientras haya cartas guardadas.

```bash
gcloud run services update "$SERVICE" --project="$PROJECT" --region="$REGION" \
  --update-env-vars="SANTA_STORAGE=memory,SANTA_TEXT=local"
```

Para una reversión de código, dirigir el tráfico a una revisión previamente validada que mantenga privados los buzones. Evitar reactivar el muro público anterior.
