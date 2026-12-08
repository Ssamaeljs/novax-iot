const messages: Record<string, string> = {
  ACCEPTED: 'Medición recibida y guardada correctamente.',
  DUPLICATE: 'Este mensaje ya se recibió. No se duplicaron las mediciones.',
  REJECTED: 'El mensaje fue rechazado. Revisa los datos y la configuración de la fuente.',
  INVALID_SOURCE_CREDENTIAL: 'No se pudo autorizar la fuente. Comprueba su credencial y que esté activa.',
  UNKNOWN_FIELDS: 'La solicitud contiene campos no admitidos. Revisa los datos enviados e inténtalo de nuevo.',
  INVALID_FIELDS: 'Algunos campos no son válidos. Revisa los datos del formulario.',
  VALIDATION_ERROR: 'Revisa los campos indicados antes de continuar.',
  AUTHENTICATION_REQUIRED: 'Inicia sesión para continuar.',
  INVALID_SESSION: 'Tu sesión no es válida o ha caducado. Inicia sesión de nuevo.',
  INVALID_IDENTITY: 'No se pudo validar tu cuenta. Inicia sesión de nuevo.',
  INVALID_API_TOKEN: 'La credencial de acceso no es válida o ha caducado.',
  INVALID_CREDENTIALS: 'El usuario o la contraseña son incorrectos.',
  INVALID_CURRENT_PASSWORD: 'La contraseña actual no es correcta.',
  INVALID_PASSWORD: 'La contraseña no cumple los requisitos indicados.',
  PERMISSION_DENIED: 'No tienes permiso para realizar esta operación.',
  ROLE_REQUIRED: 'Esta operación requiere el rol de propietario.',
  SESSION_REQUIRED: 'Esta operación requiere una sesión de usuario.',
  CSRF_REJECTED: 'No se pudo validar la solicitud. Actualiza la página e inténtalo de nuevo.',
  CORS_ORIGIN_DENIED: 'No se permite acceder desde esta dirección. Utiliza la dirección autorizada de la plataforma.',
  RATE_LIMITED: 'Has realizado demasiados intentos. Espera unos minutos antes de volver a intentarlo.',
  INGEST_RATE_LIMIT: 'Se han recibido demasiados mensajes. Espera un momento y vuelve a enviarlos.',
  INTERNAL_ERROR: 'Se produjo un error en el servidor. Inténtalo de nuevo; si continúa, contacta con soporte.',
  APPLICATION_ERROR: 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.',
  INVALID_REQUEST: 'La solicitud no es válida. Revisa los datos enviados.',
  INVALID_BODY: 'Los datos enviados no tienen el formato esperado.',
  INVALID_BATCH_SIZE: 'Envía entre 1 y 500 mediciones por solicitud.',
  EMPTY_UPDATE: 'No se enviaron cambios válidos para guardar.',
  DUPLICATE_RESOURCE: 'Ya existe un registro con esos datos. Revisa si está registrado antes de crearlo otra vez.',
  RESOURCE_NOT_FOUND: 'No se encontró el registro solicitado. Actualiza el listado.',
  ENDPOINT_NOT_FOUND: 'La operación solicitada no está disponible.',
  USER_NOT_FOUND: 'No se encontró la persona seleccionada.',
  ACCOUNT_NOT_FOUND: 'No se encontró la cuenta seleccionada.',
  DEVICE_NOT_FOUND: 'No se encontró el dispositivo seleccionado.',
  SENSOR_NOT_FOUND: 'No se encontró el sensor seleccionado.',
  AUDIT_LOG_NOT_FOUND: 'No se encontró el registro de auditoría solicitado.',
  DEVICE_INACTIVE: 'El dispositivo está desactivado. Actívalo antes de gestionar sus sensores.',
  DEVICE_SCOPE_MISMATCH: 'El sensor no corresponde al dispositivo seleccionado.',
  IMMUTABLE_FIELD: 'Este dato no se puede cambiar después de crear el registro.',
  SENSOR_SCHEMA_IN_USE: 'Este sensor ya tiene mediciones. Crea otro sensor para cambiar su clave, magnitud, unidad o tipo.',
  INVALID_RANGE: 'El valor mínimo no puede ser mayor que el máximo.',
  INVALID_DATE: 'La fecha indicada no es válida.',
  INVALID_EXTERNAL_ID: 'El identificador del registro no es válido. Selecciona el registro desde el listado.',
  INVALID_AUDIT_ACTION: 'La acción seleccionada no es un filtro de auditoría válido.',
  INVALID_PROFILE: 'La configuración del modelo de datos no es válida. Revisa los campos y las conversiones.',
  INVALID_INTEGRATION_BINDING: 'Selecciona un dispositivo y un modelo de datos activos de tu organización.',
  TRANSPORT_MISMATCH: 'El protocolo de la fuente no coincide con el del dispositivo.',
  INTEGRATION_INACTIVE: 'El dispositivo o su modelo de datos está desactivado. Actívalo para recibir mediciones.',
  INVALID_INTEGRATION_MESSAGE: 'El mensaje no cumple el formato esperado. Revisa la versión, el identificador UUID y los datos enviados.',
  MEASUREMENT_TYPE_MISMATCH: 'El valor recibido no coincide con el tipo del sensor. Comprueba si requiere un número, texto, verdadero/falso o datos JSON.',
  SENSOR_PROFILE_MISMATCH: 'El sensor no coincide con el modelo de datos. Revisa la clave, magnitud, unidad y tipo.',
  MESSAGE_ID_CONFLICT: 'Este identificador de mensaje ya se utilizó con otros datos. Usa un identificador nuevo para una medición diferente.',
  INVALID_MQTT_JSON: 'El mensaje MQTT no contiene datos JSON válidos o su codificación no es correcta.',
  INVALID_MQTT_TOPIC: 'El destino MQTT no es válido. Utiliza el tópico indicado en la configuración de la fuente.',
  RETAINED_TELEMETRY_REJECTED: 'No se aceptan mensajes MQTT retenidos. Desactiva la opción de retención al publicar.',
  MQTT_PACKET_TOO_LARGE: 'El mensaje MQTT supera el tamaño permitido. Reduce los datos enviados.',
  MQTT_CONNECTION_ERROR: 'No se pudo conectar con el servidor MQTT. Revisa su disponibilidad y las credenciales de conexión.',
  MQTT_SUBSCRIBE_FAILED: 'No se pudo activar la recepción MQTT. Revisa los permisos de suscripción del servidor.',
  MQTT_ACK_FAILED: 'La medición se procesó, pero no se pudo enviar su confirmación MQTT.',
  INGEST_TEMPORARY_FAILURE: 'No se pudo guardar la medición en este momento. Reintenta con el mismo identificador de mensaje.',
  INGEST_STOPPED: 'La recepción de mensajes está detenida. Inténtalo cuando el servicio vuelva a estar disponible.',
  HTTPS_REQUIRED: 'La recepción requiere una conexión segura HTTPS.',
  INVALID_TELEMETRY_RANGE: 'Selecciona uno de los periodos disponibles para consultar las mediciones.',
  PROJECT_INACTIVE: 'El proyecto está desactivado. Actívalo antes de gestionar su tablero.',
  INVALID_BOARD: 'La configuración del tablero no es válida. Revisa los widgets y sus posiciones.',
  BOARD_VERSION_CONFLICT: 'Otra persona modificó el tablero. Actualízalo antes de volver a guardar.',
  WIDGET_NOT_FOUND: 'No se encontró el widget seleccionado. Actualiza el tablero.',
  WIDGET_LOCKED: 'Desbloquea el widget antes de moverlo o cambiar su tamaño.',
  WIDGET_OVERLAP: 'Los widgets se superponen. Muévelos para que no ocupen el mismo espacio.',
  INVALID_WIDGET_SENSORS: 'Selecciona sensores activos y disponibles para este tablero.',
  INCOMPATIBLE_WIDGET_SENSORS: 'Para comparar sensores, utiliza la misma magnitud, unidad y tipo de dato.',
  NUMERIC_SENSOR_REQUIRED: 'Este widget requiere un sensor de tipo numérico.',
  INVALID_WIDGET_RULES: 'Revisa los sensores, valores y colores de las reglas del widget.',
  UNSAFE_WIDGET_CONTENT: 'El widget admite HTML y CSS sin scripts ni recursos externos.',
  SYSTEM_ROLE_IMMUTABLE: 'Los roles protegidos del sistema no se pueden modificar ni eliminar.',
  INVALID_PERMISSIONS: 'Uno o varios permisos seleccionados ya no están disponibles.',
  INVALID_ROLES: 'Uno o varios roles seleccionados no son válidos.',
  INVALID_SCOPES: 'Los permisos de la credencial no son válidos.',
  SCOPE_ESCALATION: 'No puedes asignar a una credencial permisos que tu cuenta no tiene.',
  SCOPES_REQUIRED: 'Selecciona al menos un permiso para la credencial.',
  INVALID_RESET_TOKEN: 'El enlace de recuperación no es válido o ha caducado. Solicita uno nuevo.',
  RECOVERY_NOT_CONFIGURED: 'La recuperación de contraseña no está disponible. Contacta con el administrador.',
  REGISTRATION_DISABLED: 'El registro público no está habilitado. Solicita una cuenta al administrador.',
  BOOTSTRAP_ALREADY_COMPLETED: 'La plataforma ya está inicializada. Accede con una cuenta existente.',
  BOOTSTRAP_NOT_CONFIGURED: 'La inicialización no está configurada. Contacta con el administrador.',
  INVALID_BOOTSTRAP_SECRET: 'No se pudo autorizar la inicialización de la plataforma.',
  INVALID_ORGANIZATION: 'La organización indicada no corresponde a esta instalación.',
  ORGANIZATION_NOT_CONFIGURED: 'La organización no está configurada. Contacta con el administrador.',
};
const fields: Record<string, string> = {
  name: 'Nombre', first_name: 'Nombres', last_name: 'Apellidos', username: 'Usuario', email: 'Correo electrónico',
  password: 'Contraseña', current_password: 'Contraseña actual', id_card: 'Documento de identidad',
  device_external_id: 'Dispositivo', sensor_external_id: 'Sensor', profile_external_id: 'Modelo de datos',
  user_external_id: 'Persona', account_external_id: 'Cuenta', external_id: 'Identificador',
  protocol: 'Protocolo', transport: 'Protocolo', device_type: 'Tipo de dispositivo',
  key: 'Clave', metric: 'Magnitud', unit: 'Unidad', source_unit: 'Unidad de origen', data_type: 'Tipo de dato',
  minimum_value: 'Valor mínimo', maximum_value: 'Valor máximo', value: 'Valor', quality: 'Calidad',
  message_id: 'Identificador del mensaje', schema_version: 'Versión del mensaje', payload: 'Datos del mensaje',
  observed_at: 'Fecha de medición', received_at: 'Fecha de recepción',
  heartbeat_timeout_seconds: 'Tiempo máximo sin recibir datos', sampling_interval_seconds: 'Intervalo de medición',
  mappings: 'Campos del modelo', path: 'Ruta del campo', sensor_key: 'Clave del sensor', scale: 'Escala', offset: 'Desplazamiento',
  title: 'Título', description: 'Descripción', permission_keys: 'Permisos', role_external_ids: 'Roles', scopes: 'Permisos',
};
const generic = 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.';
export function userMessage(code: unknown, fallback?: unknown): string {
  if (typeof code === 'string' && Object.hasOwn(messages, code)) return messages[code];
  if (typeof fallback === 'string' && fallback.trim() && !/^[A-Z][A-Z0-9_]+$/.test(fallback.trim())
    && !/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/.test(fallback)
    && !/Internal Server Error|Http failure|Unexpected token|Request failed|fetch failed|Failed to fetch|NetworkError|Cannot read properties|Sequelize|SQLSTATE/i.test(fallback)) return fallback;
  return generic;
}
export function apiErrorMessage(body: unknown, status: number): string {
  if (!status || status >= 502) return 'No se pudo conectar con el servidor. Comprueba la conexión e inténtalo de nuevo.';
  const data = body && typeof body === 'object' ? body as Record<string, unknown> : {};
  const message = status >= 500 ? messages['INTERNAL_ERROR'] : userMessage(data['code'], data['error']);
  if (data['code'] === 'UNKNOWN_FIELDS' && Array.isArray(data['details'])) {
    const names = data['details'].filter((field): field is string => typeof field === 'string' && Object.hasOwn(fields, field)).slice(0, 4).map((field) => fields[field]);
    return names.length ? `${message} Campos: ${names.join(', ')}.` : message;
  }
  const details = status < 500 && Array.isArray(data['details']) ? data['details']
    .filter((item): item is { field: string; message: string } => !!item && typeof item === 'object' && typeof item.field === 'string' && typeof item.message === 'string')
    .slice(0, 4)
    .map((item) => `${Object.hasOwn(fields, item.field) ? fields[item.field] : 'Campo del formulario'}: ${userMessage(undefined, item.message)}`)
    .join('. ') : '';
  return details ? `${message} ${details}` : message;
}
