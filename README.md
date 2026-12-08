# User Gateway

MÓDULO 1 - AUTENTICACIÓN, ROLES Y APROBACIONES

Construye únicamente el Módulo 1 de una aplicación llamada “Compras”. No desarrolles módulos futuros ni agregues funcionalidades no solicitadas.

Tecnologías

* React + TypeScript

* Supabase

* Tailwind

* Responsive para móvil y escritorio

Objetivo

Crear el sistema de acceso y gestión de usuarios.

Roles

La aplicación tendrá únicamente 3 roles:

* Administrador

* Compras

* Proveedor

Registro

Crear pantalla de registro.

Campos comunes:

* Nombre

* Apellido

* Correo electrónico

* Contraseña

* Confirmar contraseña

* Tipo de usuario

Tipos de usuario:

* Administrador

* Compras

* Proveedor

Regla crítica para Administradores

Si no existe ningún administrador registrado:

* Permitir registrar al primer administrador automáticamente.

* Su estado debe quedar APROBADO.

Si ya existe un administrador:

* Todo nuevo administrador queda en estado PENDIENTE.

* Debe ser aprobado por un administrador existente.

Registro de Compras

Campos:

* Nombre

* Apellido

* Correo

* Contraseña

Estado inicial:

PENDIENTE

Debe ser aprobado por un administrador.

Registro de Proveedor

Campos obligatorios:

* Nombre

* Apellido

* Empresa

* RFC

* Teléfono

* Correo

* Contraseña

Validar que RFC y teléfono sean obligatorios.

Estado inicial:

PENDIENTE

Debe ser aprobado por un administrador.

Estados de usuario

Crear catálogo:

* Pendiente

* Aprobado

* Rechazado

Inicio de sesión

Solo usuarios APROBADOS pueden ingresar.

Si el usuario está pendiente mostrar:

“Tu cuenta está pendiente de aprobación por un administrador.”

Si está rechazado mostrar:

“Tu solicitud fue rechazada.”

Dashboard por rol

Administrador:

* Total usuarios

* Usuarios pendientes

* Compradores activos

* Proveedores activos

Compras:

* Bienvenida simple

* Sin funcionalidades adicionales todavía

Proveedor:

* Bienvenida simple

* Sin funcionalidades adicionales todavía

Panel de aprobación

Visible únicamente para Administrador.

Mostrar tabla con:

* Nombre

* Apellido

* Empresa (si aplica)

* Correo

* Rol

* Estado

* Fecha de registro

Acciones:

* Aprobar

* Rechazar

Base de datos

Crear tablas:

users

profiles

El perfil debe almacenar:

id

nombre

apellido

email

rol

estado

empresa

rfc

telefono

created_at

Seguridad

Implementar Row Level Security.

Los usuarios solamente pueden visualizar su propio perfil.

Los administradores pueden visualizar todos los perfiles.

Restricciones

No construir todavía:

* Compras

* Facturas

* Cotizaciones

* Licitaciones

* Reportes

* Departamentos

* Insumos

Entregar un módulo completamente funcional antes de continuar.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://proveedoresvp.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/e8e8e2b2-b6a2-4a82-bfbb-f300530d6dc6).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
