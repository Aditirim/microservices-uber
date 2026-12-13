const amqp = require('amqplib');

const RABBITMQ_URL = process.env.RABBIT_URL;

let connection, channel, connectPromise;

async function connect() {
    if (channel) return channel;
    if (!connectPromise) {
        connectPromise = (async () => {
            try {
                connection = await amqp.connect(RABBITMQ_URL);
                connection.on('error', (err) => {
                    console.error('RabbitMQ connection error:', err.message);
                });
                connection.on('close', () => {
                    connection = null;
                    channel = null;
                    connectPromise = null;
                });
                channel = await connection.createChannel();
                channel.on('error', (err) => {
                    console.error('RabbitMQ channel error:', err.message);
                });
                console.log('Connected to RabbitMQ');
                return channel;
            } catch (err) {
                connectPromise = null;
                throw err;
            }
        })();
    }
    return connectPromise;
}

async function subscribeToQueue(queueName, callback) {
    const activeChannel = await connect();
    await activeChannel.assertQueue(queueName);
    activeChannel.consume(queueName, async (message) => {
        if (!message) return;
        try {
            const handled = await callback(message.content.toString());
            if (handled === false) {
                activeChannel.nack(message, false, true);
                return;
            }
            activeChannel.ack(message);
        } catch (err) {
            console.error(`Error processing message on queue "${queueName}":`, err.message);
            activeChannel.nack(message, false, false);
        }
    });
}

async function publishToQueue(queueName, data) {
    const activeChannel = await connect();
    await activeChannel.assertQueue(queueName);
    activeChannel.sendToQueue(queueName, Buffer.from(data));
}

module.exports = {
    subscribeToQueue,
    publishToQueue,
    connect,
};
