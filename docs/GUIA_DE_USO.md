# Guía breve de uso · Training Management App

**Versión académica del MVP; utilizar únicamente cuentas y datos ficticios.** Para ingresar, abrir `/login` en el servidor local de desarrollo configurado.

## Acceso común

Las cuentas se crean mediante invitación autorizada. La persona recibe un enlace, establece su contraseña e inicia sesión con el correo invitado. Si la olvida, puede solicitar recuperación desde el login. El acceso depende del rol y del estado activo de la cuenta. La prueba de correo se realiza mediante Mailtrap Sandbox, no mediante entrega real al destinatario.

## Entrenadora: preparar y publicar

1. Entrar en **Alumnas** y crear o abrir una ficha. Consultar o cambiar la **responsable del seguimiento**. Desde la ficha, enviar invitación a una alumna aún no vinculada.
2. En **Ejercicios**, crear o actualizar el catálogo de indicaciones y enlaces demostrativos.
3. En **Planificación → Plantillas**, crear o editar un modelo reutilizable. Una plantilla no es todavía la rutina publicada de una alumna.
4. Abrir la plantilla y **crear un borrador** para la alumna seleccionada. Personalizar días, ejercicios, series y prescripciones según necesidad. **Guardar** y comprobar el contenido antes de publicar.
5. **Publicar** el borrador confirmado. La rutina pasa a estar disponible para la alumna y queda registrada una versión histórica.
6. Consultar **Rutinas vigentes** y los **historiales** desde la ficha de la alumna.

**Importante:** la creación de un borrador no publica automáticamente; la publicación puede ser rechazada si hay un entrenamiento abierto o si el borrador cambió desde que se cargó.

## Colaboradora: consultar

1. Entrar a **Alumnas asignadas**.
2. Abrir la ficha de una alumna de la que sea responsable actualmente.
3. Consultar la rutina vigente, versiones anteriores y entrenamientos finalizados, o visitar la biblioteca de ejercicios.

La colaboradora **no edita** fichas, responsables, rutinas ni cargas. Cuando se revoca la asignación, deja de tener acceso a los datos correspondientes, incluso mediante enlaces conocidos.

## Alumna: registrar y consultar

1. Entrar a **Mi rutina actual** para conocer todos los días y ejercicios publicados.
2. En **Entrenar**, consultar los días disponibles y los nombres de ejercicios previstos; escoger el día adecuado según su planificación y disponibilidad del gimnasio.
3. Durante una sesión **abierta**, marcar las series realizadas y registrar, si lo desea, la carga en kg o lb. El campo vacío no equivale a cero.
4. Esperar la confirmación de **Guardado** antes de finalizar. Si ocurre una interrupción, revisar los cambios pendientes y el estado de conexión al volver al mismo navegador.
5. Revisar y **confirmar el cierre definitivo**. El entrenamiento cerrado queda en solo lectura y se puede consultar en **Historial**.

**Atención:** el listado semanal es una ayuda visual, no una prohibición de repetir un día impuesta por la base de datos. No se garantiza operación offline completa.

## Consultas frecuentes

- **¿Por qué no puedo publicar?** Comprobar si la alumna tiene una sesión abierta o si el borrador requiere guardar/refrescar cambios.
- **¿Por qué no puedo editar un entrenamiento?** Los entrenamientos cerrados no pueden modificarse.
- **¿Por qué una colaboradora no ve una alumna?** Revisar que tenga una asignación vigente.
- **¿Dónde llegan los correos durante la práctica?** Al Sandbox configurado en Mailtrap.
- **¿Puedo utilizarlo con alumnas reales?** No se declara preparado para producción ni tratamiento de datos reales.
