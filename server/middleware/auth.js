import jwt from 'jsonwebtoken';

const authMiddleware = (req, res, next) => {
    // Get token from header
    const token = req.header('x-auth-token');

    // Check if not token
    if (!token) {
        return res.status(401).json({ msg: 'No token, authorization denied' });
    }

    // Verify token
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET || 'nextron_super_secret_jwt_key_change_in_production');
        req.user = decoded.user;
        next();
    // eslint-disable-next-line no-unused-vars
    } catch (_err) {
        res.status(401).json({ msg: 'Token is not valid' });
    }
};

export default authMiddleware;
