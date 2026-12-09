CREATE DATABASE IF NOT EXISTS jeans_kadonia
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE jeans_kadonia;

CREATE TABLE IF NOT EXISTS roles (
  id_rol INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(50) NOT NULL,
  descripcion VARCHAR(255) NULL,
  PRIMARY KEY (id_rol),
  UNIQUE KEY uq_roles_nombre (nombre)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS usuarios (
  id_usuario INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre_completo VARCHAR(150) NOT NULL,
  usuario VARCHAR(80) NOT NULL,
  password VARCHAR(255) NOT NULL,
  id_rol INT UNSIGNED NOT NULL,
  estado TINYINT(1) NOT NULL DEFAULT 1,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_usuario),
  UNIQUE KEY uq_usuarios_usuario (usuario),
  KEY idx_usuarios_id_rol (id_rol),
  CONSTRAINT fk_usuarios_roles
    FOREIGN KEY (id_rol) REFERENCES roles (id_rol)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categorias (
  id_categoria INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(100) NOT NULL,
  descripcion VARCHAR(255) NULL,
  estado TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_categoria),
  UNIQUE KEY uq_categorias_nombre (nombre)
) ENGINE=InnoDB;

INSERT IGNORE INTO categorias (id_categoria, nombre, descripcion) VALUES
  (1, 'Categoría 1', 'Categoría inicial'),
  (2, 'Categoría 2', 'Categoría inicial'),
  (3, 'Categoría 3', 'Categoría inicial');

CREATE TABLE IF NOT EXISTS clientes (
  id_cliente INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(150) NOT NULL,
  documento VARCHAR(40) NULL,
  telefono VARCHAR(30) NULL,
  correo VARCHAR(150) NULL,
  direccion VARCHAR(255) NULL,
  estado TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_cliente),
  UNIQUE KEY uq_clientes_documento (documento),
  UNIQUE KEY uq_clientes_correo (correo)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS proveedores (
  id_proveedor INT UNSIGNED NOT NULL AUTO_INCREMENT,
  nombre VARCHAR(150) NOT NULL,
  documento VARCHAR(40) NULL,
  telefono VARCHAR(30) NULL,
  correo VARCHAR(150) NULL,
  direccion VARCHAR(255) NULL,
  estado TINYINT(1) NOT NULL DEFAULT 1,
  PRIMARY KEY (id_proveedor),
  UNIQUE KEY uq_proveedores_documento (documento),
  UNIQUE KEY uq_proveedores_correo (correo)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS productos (
  id_producto INT UNSIGNED NOT NULL AUTO_INCREMENT,
  codigo VARCHAR(60) NOT NULL,
  referencia VARCHAR(100) NOT NULL,
  nombre VARCHAR(150) NOT NULL,
  id_categoria INT UNSIGNED NOT NULL,
  talla VARCHAR(30) NOT NULL,
  color VARCHAR(50) NOT NULL,
  precio_compra DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  precio_venta DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  stock_minimo INT UNSIGNED NOT NULL DEFAULT 5,
  estado TINYINT(1) NOT NULL DEFAULT 1,
  fecha_creacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_producto),
  UNIQUE KEY uq_productos_codigo (codigo),
  UNIQUE KEY uq_productos_referencia (referencia),
  KEY idx_productos_id_categoria (id_categoria),
  CONSTRAINT fk_productos_categorias
    FOREIGN KEY (id_categoria) REFERENCES categorias (id_categoria)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_productos_precios
    CHECK (precio_compra >= 0 AND precio_venta >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventario (
  id_inventario INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_producto INT UNSIGNED NOT NULL,
  cantidad INT UNSIGNED NOT NULL DEFAULT 0,
  fecha_actualizada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_inventario),
  UNIQUE KEY uq_inventario_id_producto (id_producto),
  CONSTRAINT fk_inventario_productos
    FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
    ON UPDATE CASCADE
    ON DELETE RESTRICT
) ENGINE=InnoDB;

INSERT INTO inventario (id_producto, cantidad)
SELECT p.id_producto, 0
FROM productos p
LEFT JOIN inventario i ON i.id_producto = p.id_producto
WHERE i.id_producto IS NULL;

CREATE TABLE IF NOT EXISTS movimientos_inventario (
  id_movimiento INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_producto INT UNSIGNED NOT NULL,
  id_usuario INT UNSIGNED NULL,
  tipo ENUM('entrada', 'salida', 'ajuste') NOT NULL,
  cantidad INT UNSIGNED NOT NULL,
  motivo VARCHAR(255) NULL,
  fecha_movimiento TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_movimiento),
  KEY idx_movimientos_producto_fecha (id_producto, fecha_movimiento),
  KEY idx_movimientos_id_usuario (id_usuario),
  CONSTRAINT fk_movimientos_productos
    FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_movimientos_usuarios
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ventas (
  id_venta INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_cliente INT UNSIGNED NULL,
  id_usuario INT UNSIGNED NOT NULL,
  fecha_venta TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  modo_pago VARCHAR(40) NOT NULL,
  subtotal DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  descuento DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  estado VARCHAR(20) NOT NULL DEFAULT 'completada',
  PRIMARY KEY (id_venta),
  KEY idx_ventas_id_cliente (id_cliente),
  KEY idx_ventas_id_usuario_fecha (id_usuario, fecha_venta),
  CONSTRAINT fk_ventas_clientes
    FOREIGN KEY (id_cliente) REFERENCES clientes (id_cliente)
    ON UPDATE CASCADE
    ON DELETE SET NULL,
  CONSTRAINT fk_ventas_usuarios
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_ventas_totales
    CHECK (subtotal >= 0 AND descuento >= 0 AND total >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS detalle_ventas (
  id_detalle_venta INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_venta INT UNSIGNED NOT NULL,
  id_producto INT UNSIGNED NOT NULL,
  cantidad INT UNSIGNED NOT NULL,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  descuento DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  subtotal DECIMAL(12, 2) NOT NULL,
  PRIMARY KEY (id_detalle_venta),
  KEY idx_detalle_ventas_id_venta (id_venta),
  KEY idx_detalle_ventas_id_producto (id_producto),
  CONSTRAINT fk_detalle_ventas_ventas
    FOREIGN KEY (id_venta) REFERENCES ventas (id_venta)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_detalle_ventas_productos
    FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_detalle_ventas_valores
    CHECK (cantidad > 0 AND precio_unitario >= 0 AND descuento >= 0 AND subtotal >= 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reembolsos (
  id_reembolso INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_venta INT UNSIGNED NOT NULL,
  id_usuario INT UNSIGNED NOT NULL,
  fecha_reembolso TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  monto DECIMAL(12, 2) NOT NULL,
  metodo_pago VARCHAR(40) NOT NULL,
  motivo VARCHAR(255) NOT NULL,
  PRIMARY KEY (id_reembolso),
  KEY idx_reembolsos_venta_fecha (id_venta, fecha_reembolso),
  CONSTRAINT fk_reembolsos_ventas
    FOREIGN KEY (id_venta) REFERENCES ventas (id_venta)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_reembolsos_usuarios
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_reembolsos_monto CHECK (monto > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS detalle_reembolsos (
  id_detalle_reembolso INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_reembolso INT UNSIGNED NOT NULL,
  id_detalle_venta INT UNSIGNED NOT NULL,
  cantidad_devuelta INT UNSIGNED NOT NULL,
  PRIMARY KEY (id_detalle_reembolso),
  UNIQUE KEY uq_detalle_reembolsos_linea (
    id_reembolso,
    id_detalle_venta
  ),
  KEY idx_detalle_reembolsos_detalle_venta (id_detalle_venta),
  CONSTRAINT fk_detalle_reembolsos_reembolsos
    FOREIGN KEY (id_reembolso) REFERENCES reembolsos (id_reembolso)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_detalle_reembolsos_detalle_ventas
    FOREIGN KEY (id_detalle_venta)
    REFERENCES detalle_ventas (id_detalle_venta)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_detalle_reembolsos_cantidad CHECK (cantidad_devuelta > 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compras (
  id_compra INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_proveedor INT UNSIGNED NULL,
  id_usuario INT UNSIGNED NOT NULL,
  fecha_compra TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total DECIMAL(12, 2) NOT NULL DEFAULT 0.00,
  estado VARCHAR(20) NOT NULL DEFAULT 'recibida',
  PRIMARY KEY (id_compra),
  KEY idx_compras_id_proveedor (id_proveedor),
  KEY idx_compras_id_usuario_fecha (id_usuario, fecha_compra),
  CONSTRAINT fk_compras_proveedores
    FOREIGN KEY (id_proveedor) REFERENCES proveedores (id_proveedor)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT fk_compras_usuarios
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_compras_total
    CHECK (total >= 0)
) ENGINE=InnoDB;

ALTER TABLE compras
  MODIFY id_proveedor INT UNSIGNED NULL;

CREATE TABLE IF NOT EXISTS detalle_compras (
  id_detalle_compra INT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_compra INT UNSIGNED NOT NULL,
  id_producto INT UNSIGNED NOT NULL,
  cantidad INT UNSIGNED NOT NULL,
  precio_unitario DECIMAL(12, 2) NOT NULL,
  subtotal DECIMAL(12, 2) NOT NULL,
  PRIMARY KEY (id_detalle_compra),
  KEY idx_detalle_compras_id_compra (id_compra),
  KEY idx_detalle_compras_id_producto (id_producto),
  CONSTRAINT fk_detalle_compras_compras
    FOREIGN KEY (id_compra) REFERENCES compras (id_compra)
    ON UPDATE CASCADE
    ON DELETE CASCADE,
  CONSTRAINT fk_detalle_compras_productos
    FOREIGN KEY (id_producto) REFERENCES productos (id_producto)
    ON UPDATE CASCADE
    ON DELETE RESTRICT,
  CONSTRAINT chk_detalle_compras_valores
    CHECK (cantidad > 0 AND precio_unitario >= 0 AND subtotal >= 0)
) ENGINE=InnoDB;

INSERT IGNORE INTO roles (nombre, descripcion) VALUES
  ('administrador', 'Acceso de administración'),
  ('supervisor', 'Acceso de supervisión'),
  ('vendedor', 'Acceso de ventas');

CREATE TABLE IF NOT EXISTS preferencias_usuario (
  id_usuario INT UNSIGNED NOT NULL,
  tema ENUM('claro', 'oscuro') NOT NULL DEFAULT 'claro',
  fecha_actualizacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id_usuario),
  CONSTRAINT fk_preferencias_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS auditoria (
  id_evento BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  id_usuario INT UNSIGNED NULL,
  accion VARCHAR(80) NOT NULL,
  entidad VARCHAR(50) NOT NULL,
  entidad_id BIGINT UNSIGNED NULL,
  motivo VARCHAR(255) NOT NULL,
  detalles TEXT NULL,
  fecha_evento TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id_evento),
  KEY idx_auditoria_fecha (fecha_evento),
  KEY idx_auditoria_entidad (entidad, entidad_id, fecha_evento),
  KEY idx_auditoria_usuario (id_usuario, fecha_evento),
  CONSTRAINT fk_auditoria_usuario
    FOREIGN KEY (id_usuario) REFERENCES usuarios (id_usuario)
    ON UPDATE CASCADE
    ON DELETE SET NULL
) ENGINE=InnoDB;
