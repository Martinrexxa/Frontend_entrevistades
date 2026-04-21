# Formulario_Frontend

## Deploy en Vercel

Este frontend usa Vite y necesita una variable de entorno para conectarse al backend.

### Variable requerida

- `VITE_API_URL`

Valor esperado:

```env
VITE_API_URL=https://tu-backend.onrender.com/api
```

Importante: el valor debe terminar en `/api`.

### Pasos en Vercel

1. Entra a `Add New` -> `Project`.
2. Importa el repositorio `Frontend_entrevistades`.
3. Framework Preset: `Vite`.
4. En `Environment Variables`, agrega `VITE_API_URL`.
5. Haz el deploy.

### Si el backend aun no esta listo

Puedes desplegar el frontend primero con un valor temporal y luego cambiar `VITE_API_URL` desde la configuracion del proyecto en Vercel para volver a desplegar.
