const { ValidationError, UniqueConstraintError } = require("sequelize");
const { userMessage } = require('./userMessages');

function handleError(error, res) {
  // Never log ORM statements, values, password hashes or authentication tokens.
  if (!error.isOperational)
    console.error({ name: error.name, code: error.code || "INTERNAL_ERROR" });

  if (error.isOperational) {
    return res.status(error.status).json({
      error: userMessage(error.code, error.message),
      code: error.code,
      ...(error.details ? { details: error.details } : {}),
    });
  }

  if (error instanceof UniqueConstraintError) {
    return res.status(409).json({
      error: "Registro duplicado",
      code: "DUPLICATE_RESOURCE",
    });
  }

  if (error instanceof ValidationError) {
    return res.status(400).json({
      error: "Error de validación",
      code: "VALIDATION_ERROR",
      details: error.errors.map(() => 'Uno de los campos no cumple los requisitos. Revisa los datos del formulario.'),
    });
  }

  return res.status(500).json({
    error: userMessage('INTERNAL_ERROR'),
    code: "INTERNAL_ERROR",
  });
}

module.exports = handleError;
