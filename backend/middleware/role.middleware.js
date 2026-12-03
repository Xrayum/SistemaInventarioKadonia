module.exports = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.rol)) {
    return res.status(403).json({
      mensaje: "No tienes permisos para realizar esta acción."
    });
  }

  return next();
};
