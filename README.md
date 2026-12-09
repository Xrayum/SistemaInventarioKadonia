# Jeans Kadonia

**Proyecto académico desarrollado por estudiantes del SENA, 2026.**

## Presentación

Jeans Kadonia es un sistema para organizar una tienda de ropa. Permite llevar los productos, las existencias, las compras, las ventas y la información de clientes y proveedores.

## Objetivo

Reunir en un solo lugar la información básica de una tienda y ayudar a revisar qué productos hay, qué se compra y qué se vende.

## Funciones principales

- Registrar y actualizar productos, categorías, clientes y proveedores.
- Registrar compras y ventas con uno o varios productos.
- Consultar las existencias y recibir avisos cuando hay productos con poco stock.
- Revisar el historial de operaciones y los cambios realizados por los usuarios.
- Manejar usuarios con permisos de administrador, supervisor o vendedor.
- Permitir que solo el administrador elimine definitivamente productos, categorías, clientes, proveedores y usuarios sin historial operativo relacionado.
- Anular compras o ventas dejando el motivo. Al anular una venta, las unidades regresan al inventario.
- Registrar reembolsos totales o parciales ya realizados por fuera del sistema, con motivo y método de pago; también registrar las unidades devueltas y actualizar el inventario.
- Consultar y descargar reportes en PDF.
- Descargar comprobantes internos de venta y usar el modo oscuro.


## Herramientas utilizadas

- **Node.js y Express:** permiten poner en marcha el servidor del sistema.
- **MySQL:** guarda la información.
- **HTML, CSS y JavaScript:** se usan para crear las páginas que aparecen en pantalla.
- **PDFKit:** permite generar reportes y comprobantes en PDF.

## Cómo probar el proyecto

Se necesita Node.js 18 o más reciente y MySQL Server 8.0.

### Preparar la base de datos

En una instalación nueva, ejecuta [`database/schema.sql`](database/schema.sql) en MySQL Workbench. Esto crea la base `jeans_kadonia` y las tablas necesarias.


### Configurar la conexión

1. Crea en MySQL una cuenta para el programa. Cambia la contraseña de ejemplo por una propia:

   ```sql
   CREATE USER 'jeans_kadonia_app'@'127.0.0.1'
     IDENTIFIED BY 'replace-with-a-private-password';
   GRANT SELECT, INSERT, UPDATE, DELETE
     ON jeans_kadonia.* TO 'jeans_kadonia_app'@'127.0.0.1';
   ```

2. Desde la carpeta `backend`, copia el archivo de ejemplo:

   ```powershell
   Copy-Item .env.example .env
   ```

3. Abre `backend/.env` y coloca el usuario y la contraseña de MySQL. Para crear una clave para `JWT_SECRET`, ejecuta:

   ```powershell
   node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"
   ```

   Copia el resultado en `JWT_SECRET`. Ojo muchachos no suban `backend/.env` a Git porque contiene datos privados. Si quieren contribuir eviten de incluir eso cuando hayan hecho mejoras para el backend. 

### Iniciar el sistema

Abre una terminal en la carpeta `backend` y ejecuta:

```powershell
npm install
npm start
```

Cuando el servidor esté funcionando, abre `http://localhost:3000` en el navegador. Si la base todavía no tiene usuarios, el sistema permite registrar el primer usuario administrador.

Para comprobar la conexión con MySQL, visita `http://localhost:3000/api/salud`.

## Pruebas automáticas

Desde la carpeta `backend`, ejecuta:

```powershell
npm test
```

Las pruebas revisan varias partes del sistema, como inventario, permisos, registro de cambios, límites de reembolsos y generación de PDF.

## Alcance del proyecto

Este es un proyecto académico que todavía puede recibir mejoras. Los comprobantes PDF son internos; no son facturas electrónicas. Anular una venta devuelve las unidades al inventario, pero no registra un reembolso. El módulo de reembolsos solo registra pagos devueltos por fuera de la aplicación; no transfiere dinero ni se conecta con bancos o pasarelas de pago.

La eliminación definitiva está reservada al administrador y requiere un motivo y confirmación. Se bloquea cuando el registro tiene relaciones operativas; además, un producto debe tener inventario en cero y no contar con movimientos ni detalles de compras o ventas. No se eliminan ventas, compras ni reembolsos. Los eventos de auditoría se conservan; si se elimina un usuario, la base de datos puede dejar sin vínculo el usuario asociado a sus eventos anteriores.

## Mejoras futuras

Estas ideas todavía no están implementadas; se proponen como posibles pasos para continuar el proyecto:

- Publicar el sistema en un dominio para que se pueda acceder desde internet.
- Guardar la base de datos en un servicio en la nube y limitar quién puede conectarse.
- Configurar copias de seguridad fuera del computador y probar cómo recuperar la información.

## Archivos de referencia

- [`database/schema.sql`](database/schema.sql): crea las tablas de la base de datos.
- [`backend/.env.example`](backend/.env.example): muestra qué datos necesita la conexión.
- [`frontend/config.js`](frontend/config.js): indica a la página dónde encontrar el servidor.

## Repositorio

[Xrayum/SistemaInventarioKadonia](https://github.com/Xrayum/SistemaInventarioKadonia)
