const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize({
    dialect: 'mysql',
    host: process.env.DB_HOST || 'localhost',
    port: process.env.DB_PORT || 3306,
    database: process.env.DB_NAME || 'mkk_pos',
    username: process.env.DB_USER || 'root',
    password: process.env.DB_PASS || '',
    logging: process.env.DB_LOGGING === 'true' ? console.log : false,
    pool: {
        max: 5,
        min: 0,
        acquire: 30000,
        idle: 10000
    }
});

const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    firstName: { type: DataTypes.STRING(100), allowNull: false },
    lastName: { type: DataTypes.STRING(100), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
    phone: { type: DataTypes.STRING(20), allowNull: false },
    role: { type: DataTypes.STRING(20), defaultValue: 'customer' }
}, {
    timestamps: true,
    tableName: 'users'
});

const Payment = sequelize.define('Payment', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    token: { type: DataTypes.STRING(255) },
    firstName: { type: DataTypes.STRING(100), allowNull: false },
    lastName: { type: DataTypes.STRING(100), allowNull: false },
    email: { type: DataTypes.STRING(255), allowNull: false },
    phone: { type: DataTypes.STRING(20), allowNull: false },
    amount: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    currency: { type: DataTypes.STRING(3), defaultValue: 'GHS' },
    description: { type: DataTypes.TEXT },
    status: { type: DataTypes.STRING(20), defaultValue: 'pending' },
    resultText: { type: DataTypes.STRING(255) },
    transactionId: { type: DataTypes.STRING(100) },
    dateProcessed: { type: DataTypes.DATE },
    paymentMethod: { type: DataTypes.STRING(50) },
    paidFrom: { type: DataTypes.STRING(100) },
    paymentOption: { type: DataTypes.STRING(50) }
}, {
    timestamps: true,
    tableName: 'payments'
});

const Order = sequelize.define('Order', {
    id: { type: DataTypes.INTEGER, autoIncrement: true, primaryKey: true },
    orderId: { type: DataTypes.STRING(50), allowNull: false, unique: true },
    userId: { type: DataTypes.INTEGER, references: { model: User, key: 'id' } },
    paymentId: { type: DataTypes.INTEGER, references: { model: Payment, key: 'id' } },
    items: { type: DataTypes.TEXT },
    subtotal: { type: DataTypes.DECIMAL(10, 2) },
    vat: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    serviceCharge: { type: DataTypes.DECIMAL(10, 2), defaultValue: 0 },
    total: { type: DataTypes.DECIMAL(10, 2), allowNull: false },
    status: { type: DataTypes.STRING(20), defaultValue: 'pending' }
}, {
    timestamps: true,
    tableName: 'orders'
});

User.hasMany(Payment, { foreignKey: 'userId', as: 'payments' });
Payment.belongsTo(User, { foreignKey: 'userId', as: 'user' });
Payment.hasMany(Order, { foreignKey: 'paymentId', as: 'orders' });
Order.belongsTo(Payment, { foreignKey: 'paymentId', as: 'payment' });

module.exports = { sequelize, User, Payment, Order };