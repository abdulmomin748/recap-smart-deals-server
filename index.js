const express = require('express');
const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const app = express();
const cors = require('cors');
const port = process.env.PORT ||  3000;
const  jwt = require('jsonwebtoken');
require('dotenv').config()

const admin = require("firebase-admin");

const decoded = Buffer.from(process.env.FIREBASE_SERVICE_KEY, "base64").toString("utf8");
const serviceAccount = JSON.parse(decoded);

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount)
});


// middleware
app.use(cors());
app.use(express.json());

const logger = (req,res,next) => {

  console.log('logger function');
  next();


}

// verify with firebase token
const varifyFirebaseToken = async(req, res, next) =>{
  console.log('varifyFirebaseToken');
  
  const authorization = req.headers.authorization;
  console.log(authorization);
  
  if(!authorization){
    return res.status(403).send({message: 'unauthorized access'})
  }

  const token = authorization.split(' ')[1];

  try{
    const decodedUserInf = await admin.auth().verifyIdToken(token);
    req.token_email = decodedUserInf.email
    next();
  }
  catch(err){
    return res.status(401).send({message: 'forbidden access'})
    console.log(err);
  }
}

// verify jwt token
// const verifyJwtToken = async (req,res,next) => {
//   console.log(req.headers.authorization);
//   const authorization = req.headers.authorization;
//   if(!authorization){
//     res.status(401).send({message: 'unauthorized access'})
//   }
//   const token = authorization.split(' ')[1];
//   if(!token){
//     res.status(401).send({message: 'unauthorized access'})
//   }
  
//   jwt.verify(token, process.env.JWT_SECRET, (err, decoded) =>{
//     if(err){
//       return res.status(401).send({message: 'unauthorized access'})
//     }
//     req.current_user_email = decoded.email;
//     next();
//     console.log(authorization,token,process.env.JWT_SECRET,decoded);
//   })
  
// }


// smart-deals-admin  SmMxVIDEjkkN4xhz
const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASSWORD}@cluster0.evojqle.mongodb.net/?appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  }
});

async function run() {
  try {
    // await client.connect();
    // await client.db("admin").command({ ping: 1 });
    console.log("Pinged your deployment. You successfully connected to MongoDB!");


    const database = client.db('smart_db');
    const productCollection = database.collection('products');
    const bidsCollection = database.collection('bids')
    const usersCollection = database.collection('users')

    // jwt realted api
    app.post('/getToken', (req,res) => {
      const loggedUser = req.body;
      const token = jwt.sign(loggedUser, process.env.JWT_SECRET, {expiresIn: '1h'})
      res.send({token: token});
    }) 



    // user database
    app.post('/users', async (req, res) =>{
      const newUser = req.body;
      const email = req.body.email;
      const query = {email : email};
      const existingUser = await usersCollection.findOne(query);
      if(existingUser){
        //res.json() → sends JSON (best for APIs)
        return res.json('user already exist');
      }
      const result = await usersCollection.insertOne(newUser);
      res.send(result);
    })


    app.get('/all-products',async (req,res) => {
        const cursor = productCollection.find().sort({created_at: -1});
        const result = await cursor.toArray();
        res.send(result)
        
    })

    app.get('/latest-products',async (req,res) => {
      const cursor = productCollection.find().sort({created_at: -1}).limit(6);
      const result = await cursor.toArray();
      res.send(result)
      
    })


    app.get('/products/:id', async(req, res) => {
        try{
          const id = req.params.id;
          const query = { $or: [
            {_id: id}, // if id as string
            {_id: new ObjectId(id)} // if id as objectID
          ]};
          const result = await productCollection.findOne(query)
           console.log('🟡 Params ID:', id);
            console.log('🟢 Query:', query);
            console.log('🔵 Result:', result);
        res.send(result);

        }
        catch(err){
           console.error(err);
            res.status(500).send({ message: 'Error fetching product' });
        }
    })

    app.get('/products', varifyFirebaseToken, async (req, res) => {
      const email = req.query.email;
      console.log('from products get req', req.token_email,email);
      
      const query = {};

      if(email){
        if(req.token_email !== email){
          return res.status(401).send({message: 'forbidden access'})
        }
        query.email = email;
      };

      const cursor = productCollection.find(query);
      const result = await cursor.toArray();
      
      res.send(result);
      
    })
    
    app.post('/products', varifyFirebaseToken, async(req,res) => {
        console.log(req.token_email,req.headers);
        const newProduct = req.body;
        const result = await productCollection.insertOne(newProduct);
        res.send(result);
    })

    app.patch('/products/:id', async (req, res) => {
        const id = req.params.id;
        const updateProductInf = req.body;
        const query = {_id: new ObjectId(id)};
        const updateProduct = {
            $set: updateProductInf
        };
        const options = {};
        const result = await productCollection.updateOne(query,updateProduct,options);
        res.send(result)
    })

    app.delete('/products/:id', async (req,res) => {
        const id = req.params.id;
        const query = {_id: new ObjectId(id)};
        const result = await productCollection.deleteOne(query);
        res.send(result);
    })


    // bids realted task....................
    app.get('/bids', logger, varifyFirebaseToken, async (req,res) => {
      const email = req.query.email;
      console.log('from bids get req', req.token_email,email);
      
      
      const query = {};
      if(email){
        if(req.token_email !== email){
          return res.status(401).send({message: 'forbidden access'})
        }
         
        query.buyer_email = email
      }
      const cursor = bidsCollection.find(query);
      const result = await cursor.toArray();
      res.send(result);
    })
    app.get('/products/bids/:id',varifyFirebaseToken,async (req,res) => {
      const id = req.params.id;
      const query = {product: id};
      const cursor = bidsCollection.find(query);
      const result =  await cursor.toArray();
      result.sort((a,b) => Number(b.bid_price) - Number(a.bid_price));
      res.send(result);
    })
    app.get('/bids/:id', (req,res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)};
    })
    app.post('/bids', async(req,res) => {
      const newBid = req.body;
      const result = await bidsCollection.insertOne(newBid);
      res.send(result);
    })
    app.delete('/bids/:id', async (req,res) => {
      const id = req.params.id;
      const query = {_id: new ObjectId(id)};
      const result = await bidsCollection.deleteOne(query);
      res.send(result);
    })


  } finally {
    // await client.close();
  }
}
run().catch(console.dir);



app.get('/', (req,res) => {
    res.send('Welcome to Smart deals server')
})

app.listen(port, () => {
    console.log(`smart deals server1111111111 running on ${port}`);
})

// client.connect()
// .then(() => {
//     app.listen(port, () => {
//         console.log('smart server is running on port:', port);
        
//     })
// })
// .catch(console.dir);