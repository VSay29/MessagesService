
// Imports

const shajs = require('sha.js');
const fs = require('fs');
const express = require('express');
const jwt = require('jsonwebtoken');
const bodyParser = require('body-parser');
const mongoose = require('mongoose');

// Conexión a la bbdd por mongoose

mongoose.connect('mongodb://localhost:27017/message-service');
mongoose.Promise = global.Promise;

const secretWord = ",@45M3s54ge5s_S3rvIcE5432.";

/************************************/
/*** ESQUEMAS DE LA BASE DE DATOS ***/
/************************************/

// User: name, password e image

let userSchema = new mongoose.Schema({
    name: {
        type: String,
        required: true,
        minlength: 1,
        trim: true,
        unique: true
    },
    password: {
        type: String,
        required: true,
        min: 4
    },
    image: {
        type: String,
        required: true
    }
});

let User = mongoose.model('Usuarios', userSchema); // Crear el modelo

// Message: from, to, message, image, sent

let messageSchema = new mongoose.Schema({
    from: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Usuarios',
        required: true
    },
    to: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'Usuarios',
        required: true
    },
    message: {
        type: String,
        required: true,
        trim: true,
        minlength: 1
    },
    image: {
        type: String,
        required: false
    },
    sent: {
        type: String,
        required: true,
        trim: true,
        minlength: 10
    }
});

let Message = mongoose.model('Mensajes', messageSchema); // Se crea el modelo Mensajes

let app = express();
app.use(bodyParser.json());
app.use(express.static('public'));
app.use('/img', express.static(__dirname + '/img'));

/*************************/
/*** ENDPOINTS USUARIO ***/
/*************************/

/*************/
/*** LOGIN ***/
/*************/

app.post('/login', (req, res) => {
    let usuario = {
        name: req.body.name,
        password: encriptarPassword(req.body.password)
    };

    User.findOne({name: usuario.name, password: usuario.password}).then(usu => {
        if (usu != null) {
            let token = generarToken(usu);
            let result = {"ok": true, "token": token, "_id": usu._id, "name": usu.name, "image": usu.image};
            res.send(result);
        } else {
            let result = {error: true, errorMessage: "Error: Usuario no autorizado"};
            res.send(result);
        }
    }).catch (error => {
        let result = {error: true, errorMessage: "Error: Usuario o contraseña incorrectos"};
        res.send(result);
    });
});

/****************/
/*** REGISTRO ***/
/****************/

 app.post('/register', (req, res) => {
    let newUser = new User ({
        name: req.body.name,
        password: encriptarPassword(req.body.password),
        image: req.body.image
    });

    newUser.save().then(result => {
        let data = { "ok": true };
        res.send(data);
    }).catch(error => {
        let data = {"ok": false, message: "User couldn't be registered"};
        res.send(data);
    });
 });

/********************/
/*** GET USUARIOS ***/
/********************/

app.get('/users', (req, res) => {
    // todo: Validar token del usuario antes de obtener
    let token = req.headers['authorization'];
    let error = true;
    if (token) {
        token = token.substring(7);
        payload = validarToken(token);
        if (payload) {

            error = false;            

            User.find().then(result => {
                    if (result.length === 0) res.send("No hay usuarios en la base de datos");
                    else {
                        result = {"ok": true, "users": result};
                        res.send(result);
                    }
                }).catch(error => { res.send(error);});

        } else {
            let result = {error: true, errorMessage: "Error validando usuario"};
            res.send(result);
        }
    }

    if (error) {
        let result = {error: true, errorMessage: "El usuario no está autenticado"};
        res.send(result);
    }
});

/************************************/
/*** ACTUALIZAR IMAGEN DE USUARIO ***/
/************************************/

app.put('/users', (req, res) => {
    // Validar token del usuario antes de actualizar
    let token = req.headers['authorization'];
    let error = true;
    if (token) {
        token = token.substring(7);
        payload = validarToken(token);
        if (payload) {

            error = false;            

            User.findById(payload.id).then(user => {
                //console.log(user.image === img_a_base64(req.body.image));
                user.image = req.body.image.data;
                user.save().then(user => {
                    let result = {"ok": true, "imagen": user.image}
                    res.send(result);
                }).catch(error => {
                    let result = {"ok": false, "error": "Error actualizando usuario: " + user._id};
                    res.send(result);
                });
            }).catch(error => {
                let result = {error: true, errorMessage: "Usuario no encontrado"};
                res.send(result);
            });

        } else {
            let result = {error: true, errorMessage: "Error validando usuario"};
            res.send(result);
        }
    }

    if (error) {
        let result = {error: true, errorMessage: "El usuario no está autenticado"};
        res.send(result);
    }
});

/**************************/
/*** ENDPOINTS MESSAGES ***/
/**************************/

/*************************************************/
/*** OBTENER MENSAJES DE UN USUARIO REGISTRADO ***/
/*************************************************/

app.get('/messages', (req, res) => {
    // Validar token del usuario
    let token = req.headers['authorization'];
    let error = true;
    if (token) {
        token = token.substring(7);
        payload = validarToken(token);
        if (payload) {

            error = false;
            let userId = new mongoose.Types.ObjectId(payload.id); // convierte un string que representa un Id en un ObjectId válido para Mongo, necesario para realizar la consulta

            Message.find({ to: userId }).then(messages => {
                if (messages.length === 0) res.send("No hay mensajes");
                else {
                    messages = {"ok": true, "messages": messages};
                    res.send(messages);
                }
            }).catch(error => {
                let result = {"ok": false, "error": "Error obteniendo mensajes del usuario: " + payload.id};
                res.send(result);
            });

            } else {
            let result = {error: true, errorMessage: "Error validando usuario"};
            res.send(result);
        }
    }

    if (error) {
        let result = {error: true, errorMessage: "El usuario no está autenticado"};
        res.send(result);
    }
});

/**********************/
/*** ENVIAR MENSAJE ***/
/**********************/

app.post('/messages/:toUserId', (req, res) => {
    // Validar token del usuario
    let token = req.headers['authorization'];
    let error = true;
    if (token) {
        token = token.substring(7);
        payload = validarToken(token);
        if (payload) {

            error = false;

            let newMessage = new Message({
                from: payload.id,
                to: req.params.toUserId,
                message: req.body.message,
                image: req.body.image,
                sent: new Date().toISOString().split('T')[0]
            });

            newMessage.save().then(result => {
                let data = { "ok": true, result: result };
                res.send(data);
            }).catch(error => {
                let data = { "ok": false, message: error.toString() };
                res.send(data);
            });

            } else {
            let result = {error: true, errorMessage: "Error validando usuario"};
            res.send(result);
        }
    }

    if (error) {
        let result = {error: true, errorMessage: "El usuario no está autenticado"};
        res.send(result);
    }
});

/**********************/
/*** BORRAR MENSAJE ***/
/**********************/

app.delete('/messages/:id', (req, res) => {
    // Validar token del usuario
    let token = req.headers['authorization'];
    let error = true;
    if (token) {
        token = token.substring(7);
        payload = validarToken(token);
        if (payload) {

            error = false;

            Message.findByIdAndDelete(req.params.id).then(result => {
                let data = { "ok": true }
                res.send(data);
            }).catch(error => {
                let data = { "ok": false, message: "Error al borrar mensaje: " + req.params.id }
                res.send(data);
            });

            } else {
            let result = {error: true, errorMessage: "Error validando usuario"};
            res.send(result);
        }
    }

    if (error) {
        let result = {error: true, errorMessage: "El usuario no está autenticado"};
        res.send(result);
    }
});


app.listen(8080);


/*****************/
/*** FUNCIONES ***/
/*****************/

/**
 * Encriptar contraseña
 * @param { contraseña del usuario } password 
 * @returns contraseña encriptada con sha256
 */

function encriptarPassword(password) {
    return shajs('sha256').update(password).digest('hex');
}

/**
 * Pasar a formato base64
 * @param {Ruta de la imagen a convertir en base64} rutaImg 
 * @returns String de la imagen en base64
 */

function img_a_base64(rutaImg) {
    const buffer = fs.readFileSync(rutaImg);
    return buffer.toString('base64');
}

/**
 * Generar token
 * @param {Usuario a generar token} usuario 
 * @returns token para autorizar usuario
 */

function generarToken(usu) {
    return jwt.sign({id: usu._id, name: usu.name}, secretWord, {expiresIn: "30d"});
}

/**
 * Validar token
 * @param {token a verificar} token 
 * @returns si el token está autorizado o no
 */

function validarToken(token) {
    try {
        let result = jwt.verify(token, secretWord);
        return result;
    } catch (ex) {
        return {error: true, message: "Usuario no autorizado"};
    }
}