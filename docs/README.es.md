# Training Management App

[English overview](../README.md) · Español

**MVP web responsive de gestión y seguimiento de entrenamientos.** Proyecto de Práctica Profesionalizante de la Tecnicatura en Programación de **TECLAB**.

> **Estado:** edición anonimizada de un MVP académico, destinada a demostración con datos ficticios. La versión original y la instancia privada permanecen separadas. Se completaron comprobaciones locales y la autora reportó una validación interactiva satisfactoria en su Motorola el 24/12/2026. No se declara preparada para producción.

## 1. Contexto y objetivo

La preparación de rutinas, el seguimiento de alumnas y el registro de entrenamientos podían quedar distribuidos entre planillas, formularios y mensajes. Training Management App reúne esas tareas en un único recorrido: **preparar una rutina, publicarla, realizar el entrenamiento, registrar cargas y consultar el historial**, conservando quién puede acceder a cada dato.

El producto responde a un **MVP de un solo negocio** y prioriza trazabilidad, autorización por rol y uso desde el celular de las alumnas. La definición del alcance y las decisiones del proyecto se realizaron en el marco de la práctica. Se omiten referencias a la identidad del negocio y a sus personas usuarias.

## 2. Funcionalidades implementadas

| Función | Descripción |
|---|---|
| Acceso | Inicio y cierre de sesión, invitación por correo, activación y recuperación de contraseña mediante Supabase Auth. |
| Alumnas | Alta de ficha, consulta, asignación y reasignación de responsable. |
| Biblioteca | Alta, consulta y edición de ejercicios; nombre, indicaciones y enlace de demostración opcional. |
| Plantillas | Creación, consulta y edición de modelos de entrenamiento reutilizables. |
| Borradores | Copia de una plantilla para una alumna y personalización de días, ejercicios, series y prescripciones. |
| Publicación | Generación de versiones de rutina con contenido histórico independiente. |
| Entrenamiento | Elección del día, registro de series y cargas, guardado, recuperación de cambios pendientes y cierre confirmado. |
| Historial | Consulta de sesiones cerradas, cargas registradas y prescripciones correspondientes a la versión utilizada. |
| Interfaz | Diseño responsive con vistas y navegación diferenciadas para la entrenadora, colaboradora y alumna. |

### Roles

- **Entrenadora (`coach`):** administra alumnas y responsables, biblioteca de ejercicios, plantillas, borradores y publicaciones; consulta historial y rutinas.
- **Colaboradora (`collaborator`):** consulta, en modo lectura, únicamente las alumnas con asignación vigente y los datos autorizados (incluidos rutinas e historial). No edita fichas, asignaciones, rutinas ni cargas.
- **Alumna (`client`):** consulta su rutina y su historial; registra o corrige cargas mientras la sesión de entrenamiento permanezca abierta.

El alta de colaboradoras es una **operación técnica controlada**, no una función de administración disponible en la interfaz del MVP. No existe un cuarto rol de superadministración.

### Galería de la aplicación

Capturas reales de la edición anonimizada, realizadas desde un Motorola con registros ficticios. [Ver las seis vistas principales y las dos continuaciones](SCREENSHOTS.md).

## 3. Reglas principales

- La **plantilla** es reutilizable; el **borrador** es la copia personalizable para una alumna; **publicar** genera una versión histórica independiente.
- Una publicación no modifica retroactivamente sesiones ni versiones ya usadas. No se permite publicar otra versión si la alumna tiene un entrenamiento abierto.
- La alumna puede escoger el orden de los días de su rutina. La vista «Entrenar» indica días realizados o disponibles en la semana, pero **el filtro semanal es informativo**: actualmente no constituye una prohibición adicional impuesta por SQL.
- Las cargas por serie distinguen **campo vacío**, **cero** y **serie no realizada**. Se aceptan kg y lb, con hasta dos decimales. No se registran repeticiones efectivamente realizadas.
- El guardado solo debe mostrarse como confirmado tras la respuesta del servidor. Los reintentos y revisiones de resultados buscan evitar duplicados o sobrescrituras tardías.
- Cerrar un entrenamiento requiere confirmación; admite cierre parcial y deja la sesión en **solo lectura**, sin reapertura desde la interfaz.
- El respaldo temporal de cambios pendientes se realiza en **`localStorage`**, separado por cuenta y sesión. No equivale a una aplicación offline completa ni reemplaza a PostgreSQL. Al cerrar sesión se solicita confirmación y se limpian las copias locales correspondientes.
- Los permisos se comprueban en el servidor y mediante **Row-Level Security (RLS)** en PostgreSQL.

## 4. Arquitectura y tecnologías

**Arquitectura:** aplicación web responsive organizada como *monolito modular*. La aplicación Next.js contiene interfaz y operaciones del servidor; Supabase proporciona identidad y base de datos.

```mermaid
flowchart TD
    U[Usuarios en el navegador] --> W[Next.js / React / TypeScript]
    W --> A[Supabase Auth]
    W --> D[PostgreSQL en Supabase]
    D --> R[RLS, restricciones y funciones SQL]
    A --> M[Correo SMTP de prueba: Mailtrap]
    U --> L[localStorage: cambios pendientes]
    L -. sincronización bajo sesión .-> W
```

| Capa | Elección | Motivo |
|---|---|---|
| Aplicación | Next.js 16 (App Router), React 19 y TypeScript | Integrar páginas y lógica de servidor en un proyecto, con verificación de tipos. |
| Presentación | HTML semántico, CSS Modules, tipografías Antonio y Questrial | Respetar los wireframes y aislar estilos de cada pantalla. |
| Identidad | Supabase Auth y `@supabase/ssr` | Delegar credenciales, invitaciones, recuperación y manejo de sesión. |
| Persistencia | PostgreSQL administrado por Supabase | Relaciones, claves foráneas, transacciones, restricciones y versiones históricas. |
| Autorización | RLS y funciones SQL con verificaciones de rol/propiedad | Controlar el acceso incluso ante solicitudes directas a la API. |
| Correo en pruebas | Mailtrap Email Sandbox, integrado por SMTP en Supabase Auth | Verificar correos sin enviarlos a destinatarios reales. |
| Versionado | Git, GitHub y migraciones SQL | Historial y reproducibilidad de los cambios. |

### Organización del repositorio

```text
training-management-app/
├── README.md
├── docs/                         # Guía de uso
└── web/
    ├── src/
    │   ├── app/
    │   │   ├── login/            # Inicio de sesión
    │   │   ├── recuperar-acceso/ # Recuperación
    │   │   ├── establecer-clave/ # Activación y nueva contraseña
    │   │   ├── dashboard/        # Entrenadora: alumnas, ejercicios, plantillas, borradores, rutinas
    │   │   ├── colaboradora/     # Consultas por asignación vigente
    │   │   └── alumna/          # Rutina, entrenamiento e historial
    │   └── lib/
    │       ├── auth/            # Usuario activo y URL de la app
    │       ├── supabase/        # Clientes de navegador/servidor y cliente administrativo
    │       └── training/        # Utilidades del dominio
    ├── supabase/
    │   └── migrations/          # Esquema, RLS, funciones y cambios versionados
    ├── package.json
    └── next.config.ts
```

Las páginas utilizan **Server Components**, componentes cliente cuando se requiere interacción, **Server Actions** para ciertas mutaciones y funciones SQL para operaciones críticas transaccionales. La autorización de las solicitudes debe seguir validándose en su capa correspondiente.

## 5. Ejecución local para demostración

### Requisitos

- Node.js y npm compatibles con las versiones definidas en `web/package.json`.
- Un proyecto **Supabase de desarrollo nuevo y aislado** con las migraciones aplicadas y usuarios ficticios de prueba. No conectar con la instancia del proyecto original.
- Configuración de autenticación, URLs de retorno y correo de prueba en Supabase.
- Acceso autorizado a las credenciales **solo de desarrollo**. No incluir secretos en Git.

Desde PowerShell, en la carpeta `web`:

```powershell
npm.cmd ci
npm.cmd run dev
```

Abrir `http://localhost:3000/login`. Para una compilación de producción local:

```powershell
npm.cmd run build
npm.cmd run start
```

**No ejecutar `dev` y `start` simultáneamente** sobre el mismo proyecto si se pretende comprobar una sola instancia. Tras modificar archivos, `dev` actualiza normalmente la interfaz; `start` requiere volver a compilar y reiniciar.

### Variables de entorno

Crear `web/.env.local` a partir de `web/.env.example` y completar **exclusivamente con valores de desarrollo**:

```dotenv
NEXT_PUBLIC_SUPABASE_URL=...
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=...
SUPABASE_SECRET_KEY=...
APP_URL=http://localhost:3000
```

- Las variables `NEXT_PUBLIC_*` son accesibles desde el navegador y deben contener únicamente valores publicables.
- **`SUPABASE_SECRET_KEY` es privada** y se utiliza solo desde el servidor para operaciones administrativas autorizadas. Nunca incluirla en componentes cliente, repositorio, capturas o documentación compartida.
- `APP_URL` indica el origen autorizado de retorno de invitaciones y recuperación; usar HTTPS fuera de localhost.
- Las credenciales SMTP **no se guardan en este código**: se configuran en el panel de Supabase Auth para el entorno correspondiente.

Las invitaciones requieren verificar las plantillas de email de Supabase y sus enlaces de confirmación. Para pruebas se utilizó **Mailtrap Sandbox**; eso **no constituye un servicio de correo productivo** ni requiere enviar correos reales. En un despliegue futuro deberá elegirse dominio y proveedor SMTP reales, con sus políticas de entrega.

### Base de datos y migraciones

Los archivos `web/supabase/migrations/*.sql` representan la evolución del esquema y las funciones, adaptadas para esta edición independiente. No son compatibles para actualizar en sitio una instalación del proyecto original. Para un **nuevo proyecto vacío** de desarrollo previamente enlazado, revisar primero el destino y simular. No ejecutar db push contra una instancia previa o con datos reales.

```powershell
npx.cmd supabase db push --linked --dry-run
```

Aplicar `npx.cmd supabase db push --linked` **solo después de verificar el proyecto enlazado y la lista de migraciones pendientes**. No ejecutar estas instrucciones contra una base con datos reales ni compartir el token de la CLI.

## 6. Pruebas y estado de validación

En el MVP académico original se realizaron **pruebas manuales con cuentas ficticias**, entre ellas: login válido e inválido; invitación y activación; contraseña insuficiente/diferente; recuperación de acceso y rechazo de contraseña antigua; navegación por rol; asignación, reasignación y revocación; guardado/reconexión/conflictos; publicación; cierre de entrenamiento e historial; comprobaciones responsive y compilación local de producción.

La aplicación **no posee en la documentación entregada una batería automatizada de pruebas que permita afirmar cobertura total**. Esta edición cambia el identificador del rol de administración a `coach` de forma coherente en la aplicación y las migraciones. Se verificaron flujos en una instancia aislada y la autora realizó una aceptación interactiva manual; esto no implica cobertura integral.

La revisión de mantenimiento del 24/12/2026 incluyó actualización de dependencias, auditoría npm, compilación de 37 páginas, ESLint y una prueba automatizada de las 20 migraciones y 37 escenarios locales de base de datos (cinco casos básicos de autorización y 32 comprobaciones de flujo). [Ver alcance, reproducción y límites de la validación](VALIDATION.md).

## 7. Límites y pendientes

**Fuera del alcance de este MVP:** pagos, facturación, nutrición, mensajería interna, videollamadas, adjuntos de salud, notificaciones push, seguimiento automático de otras plataformas y funcionamiento offline completo.


**Pendiente funcional:** la agrupación semanal de días disponibles es una ayuda visual; su bloqueo estricto desde PostgreSQL requiere una regla de negocio y pruebas adicionales.

## 8. Guía y documentación

- [Guía breve de uso por rol](GUIA_DE_USO.md)


El proyecto cuenta además con documentación de relevamiento, alcance, requisitos, casos de uso, diseño de datos, arquitectura, decisiones y trazabilidad, elaborada durante la práctica. **La existencia de un documento de diseño no implica que todas sus funcionalidades se hayan implementado ni aprobado.**

## 9. Uso de inteligencia artificial

Se empleó inteligencia artificial como asistencia para analizar alternativas, redactar documentación, proponer y revisar código, depurar errores y diseñar pruebas. Las decisiones de alcance, la selección y revisión de soluciones, la ejecución de pruebas y la aceptación de cambios se realizaron como parte del trabajo de la práctica profesionalizante. El uso de asistencia no sustituyó comprender, validar y mantener el proyecto.

## Licencia

El código y la documentación propios se publican para su evaluación como parte del portfolio. No se concede una licencia de código abierto; se reservan los derechos sobre el material de autoría propia. La consulta y los forks en GitHub se rigen por sus condiciones de servicio. Los componentes de terceros conservan sus respectivas licencias.

## Autoría y contexto académico

**Leona Dewkass** · Práctica Profesionalizante · Tecnicatura en Programación, TECLAB.

Esta edición representa una adaptación anonimizada de una **entrega académica**, para usar exclusivamente con datos ficticios. No contiene registros de alumnas ni exportaciones de bases de datos. No supone aprobación funcional completa por parte de la referente de negocio ni autorización para tratar información real de alumnas.
