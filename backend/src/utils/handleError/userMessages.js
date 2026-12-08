const messages = {
  ACCEPTED: 'Medición recibida y guardada correctamente.',
  DUPLICATE: 'Este mensaje ya se recibió. No se duplicaron las mediciones.',
  REJECTED: 'El mensaje fue rechazado. Revisa los datos y la configuración de la fuente.',
  INVALID_SOURCE_CREDENTIAL: 'No se pudo autorizar la fuente. Comprueba su credencial y que esté activa.',
  UNKNOWN_FIELDS: 'La solicitud contiene campos no admitidos. Revisa los datos enviados.',
  INVALID_INTEGRATION_MESSAGE: 'El mensaje no cumple el formato esperado. Revisa la versión, el identificador UUID y los datos enviados.',
  MEASUREMENT_TYPE_MISMATCH: 'El valor recibido no coincide con el tipo del sensor. Comprueba el tipo de dato configurado.',
  SENSOR_PROFILE_MISMATCH: 'El sensor no coincide con el modelo de datos. Revisa la clave, magnitud, unidad y tipo.',
  MESSAGE_ID_CONFLICT: 'Este identificador de mensaje ya se utilizó con otros datos. Usa uno nuevo para una medición diferente.',
  INVALID_MQTT_TOPIC: 'El destino MQTT no es válido. Utiliza el tópico indicado en la fuente.',
  INVALID_MQTT_JSON: 'El mensaje MQTT no contiene datos JSON válidos o su codificación no es correcta.',
  MQTT_PACKET_TOO_LARGE: 'El mensaje MQTT supera el tamaño permitido. Reduce los datos enviados.',
  RETAINED_TELEMETRY_REJECTED: 'No se aceptan mensajes MQTT retenidos. Desactiva la retención al publicar.',
  INTEGRATION_INACTIVE: 'El dispositivo o su modelo de datos está desactivado. Actívalo para recibir mediciones.',
  INVALID_INTEGRATION_BINDING: 'Selecciona un dispositivo y un modelo de datos activos de tu organización.',
  TRANSPORT_MISMATCH: 'El protocolo de la fuente no coincide con el del dispositivo.',
  MQTT_CONNECTION_ERROR: 'No se pudo conectar con el servidor MQTT. Revisa su disponibilidad y las credenciales de conexión.',
  MQTT_SUBSCRIBE_FAILED: 'No se pudo activar la recepción MQTT. Revisa los permisos de suscripción.',
  MQTT_ACK_FAILED: 'La medición se procesó, pero no se pudo enviar su confirmación MQTT.',
  INGEST_TEMPORARY_FAILURE: 'No se pudo guardar la medición en este momento. Reintenta con el mismo identificador.',
  INGEST_STOPPED: 'La recepción de mensajes está detenida. Inténtalo cuando el servicio esté disponible.',
  INTERNAL_ERROR: 'Se produjo un error en el servidor. Inténtalo de nuevo; si continúa, contacta con soporte.',
};
function userMessage(code, fallback = 'No se pudo completar la operación. Revisa los datos e inténtalo de nuevo.') {
  return Object.hasOwn(messages, code) ? messages[code] : fallback;
}
module.exports = { userMessage };
