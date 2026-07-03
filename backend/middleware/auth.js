const jwt = require('jsonwebtoken');

const auth = (req, res, next) => {
  // Frontend sends token as 'x-auth-token'; also support 'Authorization: Bearer <token>'
  const token =
    req.header('x-auth-token') ||
    (req.header('Authorization') || '').replace('Bearer ', '');

  if (!token) return res.status(401).json({ message: 'No token, authorization denied' });

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET || 'secretkey123');
    req.user = decoded.user;
    next();
  } catch (err) {
    res.status(401).json({ message: 'Token is not valid' });
  }
};

module.exports = auth;
