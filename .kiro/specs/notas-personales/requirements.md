# Requirements Document

## Introduction

Aplicación web para que una persona escriba, organice y recupere sus notas
personales. Las notas se escriben en Markdown, se organizan con etiquetas y se
encuentran mediante búsqueda de texto completo. Cada usuario solo puede acceder
a sus propias notas.

El objetivo del MVP es cubrir el ciclo completo de una nota: crearla, editarla
sin fricción, encontrarla después y retirarla de la vista sin perderla.

Decisiones técnicas acordadas con el usuario:

| Área | Elección |
|---|---|
| Frontend | React + TypeScript + Vite |
| Backend | Express + TypeScript |
| Base de datos | PostgreSQL |
| Acceso a datos | Drizzle ORM |
| Formato de nota | Markdown |
| Autenticación | Propia: access token JWT + refresh token en cookie httpOnly |
| Entorno local | Docker Compose |

## Glossary

- **Nota**: unidad de contenido con título y cuerpo en Markdown, propiedad de un
  único usuario.
- **Etiqueta**: rótulo con nombre y color, propiedad de un usuario, asignable a
  varias notas.
- **Nota fijada**: nota que aparece al inicio del listado independientemente de
  su fecha de modificación.
- **Archivar**: retirar una nota del listado principal conservándola accesible
  en la vista «Archivadas».
- **Borrado suave**: marcar una nota como eliminada sin borrar la fila, de forma
  que sea restaurable desde la papelera.
- **Papelera**: vista de notas con borrado suave, purgables de forma definitiva.
- **Access token**: JWT de vida corta que autoriza las peticiones a la API.
- **Refresh token**: credencial de vida larga en cookie httpOnly usada para
  renovar el access token.
- **Paginación por cursor**: paginación basada en la fecha de modificación del
  último elemento recibido, en lugar de un desplazamiento numérico.

## Requirements

### Requisito 1: Registro de cuenta

**Historia de usuario:** Como visitante, quiero crear una cuenta con mi correo y
una contraseña, para poder guardar notas que solo yo pueda ver.

#### Criterios de aceptación

1. CUANDO el visitante envíe un correo válido y una contraseña de al menos 8
   caracteres ENTONCES el sistema DEBERÁ crear la cuenta e iniciar sesión
   automáticamente.
2. CUANDO el visitante envíe un correo ya registrado ENTONCES el sistema DEBERÁ
   responder con un error genérico que no confirme la existencia de la cuenta.
3. CUANDO el visitante envíe un correo con formato inválido o una contraseña
   demasiado corta ENTONCES el sistema DEBERÁ responder con un error de
   validación por campo.
4. CUANDO se cree una cuenta ENTONCES el sistema DEBERÁ almacenar la contraseña
   como hash con argon2 y NUNCA en texto plano.
5. CUANDO se reciban más de 5 intentos de registro desde la misma IP en 15
   minutos ENTONCES el sistema DEBERÁ rechazar los siguientes intentos.

### Requisito 2: Inicio y cierre de sesión

**Historia de usuario:** Como usuario registrado, quiero iniciar sesión y
mantenerla activa, para no tener que autenticarme en cada visita.

#### Criterios de aceptación

1. CUANDO el usuario envíe credenciales correctas ENTONCES el sistema DEBERÁ
   emitir un access token con vigencia de 15 minutos y un refresh token en
   cookie `httpOnly`, `Secure` y `SameSite=Strict`.
2. CUANDO el usuario envíe credenciales incorrectas ENTONCES el sistema DEBERÁ
   responder con un error genérico sin indicar si el fallo fue en el correo o en
   la contraseña.
3. CUANDO el access token expire y exista un refresh token válido ENTONCES el
   frontend DEBERÁ renovar el access token de forma transparente y reintentar la
   petición original.
4. CUANDO el usuario cierre sesión ENTONCES el sistema DEBERÁ invalidar el
   refresh token en servidor y eliminar la cookie.
5. CUANDO se reciba una petición a un endpoint protegido sin access token válido
   ENTONCES el sistema DEBERÁ responder 401 y el frontend DEBERÁ redirigir al
   inicio de sesión.

### Requisito 3: Aislamiento de datos por usuario

**Historia de usuario:** Como usuario, quiero garantía de que nadie más puede
leer mis notas, para confiar contenido personal a la aplicación.

#### Criterios de aceptación

1. CUANDO se ejecute cualquier consulta sobre notas o etiquetas ENTONCES el
   sistema DEBERÁ incluir el filtro por `user_id` en la propia capa de
   repositorio.
2. CUANDO un usuario solicite una nota cuyo `id` pertenece a otro usuario
   ENTONCES el sistema DEBERÁ responder 403 Forbidden.
3. CUANDO el sistema responda 403 por acceso a un recurso ajeno ENTONCES el
   cuerpo de la respuesta NO DEBERÁ incluir ningún dato del recurso ni de su
   propietario, más allá del código y un mensaje genérico.
4. CUANDO un usuario solicite una nota con un `id` que no existe ENTONCES el
   sistema DEBERÁ responder 404 Not Found.
5. CUANDO un usuario intente asociar a una nota una etiqueta que no le pertenece
   ENTONCES el sistema DEBERÁ rechazar la operación con 403 Forbidden.

### Requisito 4: Creación y edición de notas

**Historia de usuario:** Como usuario, quiero escribir notas en Markdown y que
se guarden solas, para concentrarme en el contenido.

#### Criterios de aceptación

1. CUANDO el usuario cree una nota ENTONCES el sistema DEBERÁ persistirla con
   título y cuerpo vacíos permitidos y abrir el editor enfocado.
2. CUANDO el usuario deje de escribir durante 800 ms ENTONCES el frontend DEBERÁ
   guardar los cambios automáticamente sin acción explícita.
3. MIENTRAS haya un guardado en curso el sistema DEBERÁ mostrar un indicador de
   estado con los valores «guardando», «guardado» y «error al guardar».
4. CUANDO falle un guardado automático ENTONCES el frontend DEBERÁ conservar el
   contenido local y reintentar, sin descartar lo escrito.
5. CUANDO el usuario escriba Markdown ENTONCES el sistema DEBERÁ ofrecer una
   vista previa renderizada.
6. CUANDO se renderice Markdown ENTONCES el sistema DEBERÁ sanear el HTML
   resultante para evitar ejecución de scripts.
7. CUANDO el título esté vacío ENTONCES el sistema DEBERÁ derivar un título de
   la primera línea del cuerpo para mostrarlo en el listado.

### Requisito 5: Listado y navegación de notas

**Historia de usuario:** Como usuario, quiero ver mis notas ordenadas y saltar
entre ellas rápido, para retomar lo que estaba haciendo.

#### Criterios de aceptación

1. CUANDO el usuario abra la aplicación ENTONCES el sistema DEBERÁ listar sus
   notas no archivadas ni eliminadas, ordenadas por fecha de última modificación
   descendente.
2. CUANDO el listado supere el tamaño de página ENTONCES el sistema DEBERÁ
   paginar por cursor sobre la fecha de modificación.
3. CUANDO una nota esté fijada ENTONCES el sistema DEBERÁ mostrarla antes que
   las no fijadas.
4. CUANDO se muestre una nota en el listado ENTONCES el sistema DEBERÁ incluir
   título, extracto del cuerpo, etiquetas y fecha de modificación.
5. CUANDO el usuario no tenga ninguna nota ENTONCES el sistema DEBERÁ mostrar un
   estado vacío con acción directa para crear la primera.

### Requisito 6: Organización con etiquetas

**Historia de usuario:** Como usuario, quiero etiquetar mis notas, para
agruparlas por tema.

#### Criterios de aceptación

1. CUANDO el usuario cree una etiqueta ENTONCES el sistema DEBERÁ asociarla a su
   cuenta con nombre y color.
2. CUANDO el usuario intente crear una etiqueta con un nombre que ya tiene
   ENTONCES el sistema DEBERÁ reutilizar la existente en lugar de duplicarla.
3. CUANDO el usuario asigne o quite etiquetas a una nota ENTONCES el sistema
   DEBERÁ permitir varias etiquetas por nota y varias notas por etiqueta.
4. CUANDO el usuario seleccione una etiqueta en la barra lateral ENTONCES el
   sistema DEBERÁ filtrar el listado a las notas con esa etiqueta.
5. CUANDO el usuario elimine una etiqueta ENTONCES el sistema DEBERÁ quitarla de
   todas sus notas sin eliminar las notas.

### Requisito 7: Búsqueda de texto completo

**Historia de usuario:** Como usuario, quiero buscar por palabras, para
encontrar una nota sin recordar dónde la guardé.

#### Criterios de aceptación

1. CUANDO el usuario escriba en el campo de búsqueda ENTONCES el sistema DEBERÁ
   buscar en título y cuerpo usando búsqueda de texto completo de PostgreSQL con
   configuración en español.
2. CUANDO se ejecute una búsqueda ENTONCES el sistema DEBERÁ ordenar los
   resultados por relevancia.
3. CUANDO el usuario escriba en el campo de búsqueda ENTONCES el frontend DEBERÁ
   aplicar un retardo de 300 ms antes de consultar al servidor.
4. CUANDO la búsqueda combine término y etiqueta ENTONCES el sistema DEBERÁ
   aplicar ambos filtros de forma acumulativa.
5. CUANDO una búsqueda no arroje resultados ENTONCES el sistema DEBERÁ indicarlo
   distinguiéndolo del estado «sin notas».

### Requisito 8: Archivar, eliminar y restaurar

**Historia de usuario:** Como usuario, quiero retirar notas de mi vista
principal sin perderlas, para mantener el espacio limpio.

#### Criterios de aceptación

1. CUANDO el usuario archive una nota ENTONCES el sistema DEBERÁ excluirla del
   listado principal y mostrarla en la vista «Archivadas».
2. CUANDO el usuario elimine una nota ENTONCES el sistema DEBERÁ marcarla como
   eliminada mediante borrado suave y mostrarla en la vista «Papelera».
3. CUANDO el usuario restaure una nota archivada o eliminada ENTONCES el sistema
   DEBERÁ devolverla al listado principal.
4. CUANDO el usuario vacíe la papelera ENTONCES el sistema DEBERÁ solicitar
   confirmación antes de borrar de forma definitiva.
5. CUANDO una nota lleve más de 30 días en la papelera ENTONCES el sistema
   DEBERÁ poder purgarla de forma definitiva.
6. CUANDO se listen notas ENTONCES el sistema DEBERÁ excluir por defecto las
   archivadas y las eliminadas.

### Requisito 9: Interfaz adaptable y accesible

**Historia de usuario:** Como usuario, quiero usar la aplicación en escritorio y
en móvil, y navegarla con teclado.

#### Criterios de aceptación

1. CUANDO la pantalla sea ancha ENTONCES el sistema DEBERÁ mostrar barra
   lateral, listado y editor en tres zonas simultáneas.
2. CUANDO la pantalla sea estrecha ENTONCES el sistema DEBERÁ apilar las zonas y
   permitir navegar entre ellas.
3. CUANDO el usuario navegue con teclado ENTONCES el sistema DEBERÁ exponer foco
   visible y orden de tabulación coherente en todos los controles.
4. CUANDO se muestren elementos interactivos ENTONCES el sistema DEBERÁ
   proporcionar nombres accesibles y contraste suficiente según WCAG 2.1 AA.
5. CUANDO cambie el estado de guardado o aparezca un error ENTONCES el sistema
   DEBERÁ anunciarlo mediante una región aria-live.

### Requisito 10: Entorno de desarrollo reproducible

**Historia de usuario:** Como desarrollador, quiero levantar el proyecto con un
comando, para no dedicar tiempo a configuración.

#### Criterios de aceptación

1. CUANDO se ejecute `docker compose up` ENTONCES el sistema DEBERÁ levantar
   PostgreSQL con volumen persistente y credenciales de desarrollo.
2. CUANDO se ejecute el comando de migraciones ENTONCES el sistema DEBERÁ
   aplicar el esquema desde cero sobre una base vacía.
3. CUANDO falte una variable de entorno requerida al arrancar el backend
   ENTONCES el sistema DEBERÁ fallar de inmediato con un mensaje que indique qué
   variable falta.
4. CUANDO se ejecute el comando de datos de ejemplo ENTONCES el sistema DEBERÁ
   crear un usuario de prueba con notas y etiquetas.
5. CUANDO se clone el repositorio ENTONCES el sistema DEBERÁ incluir un
   `.env.example` con todas las variables necesarias y ningún secreto real.

## Fuera del alcance del MVP

Estas piezas quedan fuera de esta iteración, pero el modelo de datos no debe
impedirlas:

- Adjuntos e imágenes en las notas
- Compartir notas o colaboración entre usuarios
- Historial de versiones de una nota
- Recuperación de contraseña por correo
- Modo offline y sincronización
- Carpetas o jerarquías anidadas
- Exportación masiva a Markdown o PDF
