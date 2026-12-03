# Jeans Kadonia — Notas de parche

## 2026-11-26

### Reportes
- Se agregaron cuatro tipos de reportes: resumen general, ventas por vendedor, compras por responsable e inventario con productos que tienen pocas existencias.

- Los reportes de ventas y compras permiten escoger un rango de fechas.

- En las ventas se muestra quién las registró y en las compras quién fue el responsable.

- Antes de descargar el reporte en PDF, se puede ver quién lo generó y en qué fecha.

- El reporte de inventario muestra cómo se encuentra actualmente el stock de los productos, por eso no permite elegir fechas.

### Apariencia

- Se agregó la opción de modo oscuro desde la parte de Configuración.

- La opción de modo oscuro queda guardada para cada usuario y se mantiene incluso si inicia sesión desde otro dispositivo.

- Se cambiaron algunos colores de los filtros, tablas y reportes para que todo se pueda ver correctamente cuando se usa el modo oscuro.

### Funciones existentes

- El sistema cuenta con diferentes tipos de usuarios: administrador, supervisor y vendedor, cada uno con sus respectivos permisos.

- Se puede cerrar sesión y también desactivar o volver a activar registros sin eliminarlos definitivamente, para no perder la información guardada.

- El sistema muestra alertas cuando hay productos con pocas existencias. Estas alertas tienen sonido y permiten silenciarlas por un tiempo.

- Los reportes se pueden descargar en formato PDF.

### Mejoras incorporadas

- Se realizaron mejoras en las opciones de configuración, en el registro de las actividades de los usuarios y en las preferencias del sistema. También se agregaron cuatro tipos de reportes que se pueden consultar y descargar en PDF.

- La opción de modo oscuro se guarda en la base de datos para cada usuario y se mantiene cuando vuelve a iniciar sesión. Si es la primera vez que entra, se conserva la configuración que ya tenía guardada en su dispositivo.

- Se agregó un registro de las actividades que se realizan en el sistema, como ventas, compras, movimientos de inventario y cambios en los registros. Allí queda guardado qué usuario hizo el cambio, la fecha, el motivo y los detalles. Cuando se desactiva o activa nuevamente un registro, el sistema pide explicar el motivo.

- Se agregaron pruebas para revisar que el registro de actividades funcione correctamente y que cada tipo de usuario tenga los permisos que le corresponden. Para ejecutarlas se utiliza el comando npm test.

- Se eliminaron algunos archivos que estaban vacíos o que ya no se utilizaban, para mantener el proyecto más organizado.

- Se organizó la dirección de conexión del frontend en un solo archivo llamado frontend/config.js. Si se utiliza el sistema en otro lugar o servidor, se puede cambiar la dirección desde ese archivo.

### Base de datos

- El archivo database/schema.sql contiene toda la información necesaria para crear la estructura de la base de datos desde cero.

- La base de datos que se está utilizando actualmente ya cuenta con las tablas necesarias para guardar las preferencias de los usuarios y el registro de actividades, por lo que no es necesario agregar otros archivos.

### Pruebas

- Para realizar las pruebas del sistema, abre una terminal en la carpeta `backend` y ejecuta `npm test`. Esto permite revisar que algunas de las funciones principales estén trabajando correctamente.

### Ejecución local

#### Requisitos

- Node.js y npm instalados.
- MySQL Server instalado y en ejecución, con un usuario y contraseña válidos.
- Un navegador web y Visual Studio Code con la extensión Live Server para abrir el frontend.
- El puerto 3000 disponible para el servidor del backend.

#### Configuración

1. Abre una terminal en la carpeta `backend`.
2. Copia `.env.example` con el nombre `.env`. En PowerShell puedes ejecutar:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Abre `backend/.env` y configura sus valores:
   - `DB_HOST`: dirección del servidor MySQL; normalmente `localhost` si está en el mismo equipo.
   - `DB_USER` y `DB_PASSWORD`: usuario y contraseña de MySQL.
   - `DB_NAME`: nombre de la base de datos; para este proyecto se utiliza `jeans_kadonia`.
   - `PORT`: puerto del backend; el valor predeterminado es `3000`.
   - `JWT_SECRET`: reemplaza el valor de ejemplo por una clave aleatoria, larga y privada. El proyecto no la genera automáticamente. Para crearla desde una terminal de Windows (PowerShell o CMD), ejecuta:

     ```text
     node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
     ```

     Copia el resultado en `backend/.env`. No publiquen ni compartan esta clave.


#### Instalación y ejecución

1. En la terminal, dentro de `backend`, instala las dependencias:

   ```bash
   npm install
   ```

2. Si todavía no has creado las tablas, abre `database/schema.sql` en MySQL Workbench y ejecútalo.
3. Inicia el backend desde la carpeta `backend`:

   ```bash
   npm start
   ```

   El servidor estará disponible en `http://localhost:3000`.

4. Abre la carpeta `frontend` en Visual Studio Code, inicia Live Server desde `index.html` y usa la dirección que muestra la extensión.

- Si la base de datos no tiene usuarios registrados, el sistema permite crear el primer usuario con permisos de administrador.

### Repositorio remoto

- Enlace al repositorio: pendiente de crear. Cuando publiques el proyecto en GitHub u otro servicio, reemplaza este texto por la URL del repositorio.

