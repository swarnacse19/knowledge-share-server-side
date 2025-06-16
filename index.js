const express = require("express");
const cors = require("cors");
require("dotenv").config();
const admin = require("firebase-admin");
const decoded = Buffer.from(process.env.FB_SERVICE_KEY, 'base64').toString('utf8')
// console.log(JSON.parse(decoded));
const serviceAccount = JSON.parse(decoded);
const { MongoClient, ServerApiVersion, ObjectId } = require("mongodb");
const app = express();
const port = process.env.PORT || 5000;

app.use(cors());
app.use(express.json());

const uri = `mongodb+srv://${process.env.DB_USER}:${process.env.DB_PASS}@cluster0.saov0by.mongodb.net/?retryWrites=true&w=majority&appName=Cluster0`;

const client = new MongoClient(uri, {
  serverApi: {
    version: ServerApiVersion.v1,
    strict: true,
    deprecationErrors: true,
  },
});

admin.initializeApp({
  credential: admin.credential.cert(serviceAccount),
});

const verifyFirebaseToken = async (req, res, next) => {
  const authHeader = req.headers?.authorization;

  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    return res.status(401).send({ message: "unauthorized access" });
  }
  const token = authHeader.split(" ")[1];

  try {
    const decoded = await admin.auth().verifyIdToken(token);
    req.decoded = decoded;
    next();
  } catch (error) {
    return res.status(401).send({ message: "unauthorized access" });
  }
};

async function run() {
  try {
    // await client.connect();

    const db = client.db("articleDB");
    const articlesCollection = db.collection("articles");
    const commentsCollection = db.collection("comments");

    app.get("/articles", async (req, res) => {
      const { category } = req.query;
      let query = {};

      if (category) {
        query = { category: category };
      }

      try {
        const result = await articlesCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error("Error fetching articles:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    app.get("/articles/author", verifyFirebaseToken, async (req, res) => {
      const { uid } = req.query;

      if (uid !== req.decoded.uid) {
        return res.status(403).send({ mesage: "forbidden access" });
      }

      if (!uid) return res.status(400).send({ error: "Missing UID" });

      const query = { author_id: uid };

      try {
        const result = await articlesCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error("Error fetching articles:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    app.patch("/articles/:id", async (req, res) => {
      const articleId = req.params.id;
      const userUid = req.body.likes;

      if (!userUid) {
        return res.status(400).send({ error: "Missing user UID" });
      }

      try {
        const result = await articlesCollection.updateOne(
          { _id: new ObjectId(articleId) },
          { $push: { likes: userUid } }
        );

        if (result.modifiedCount === 0) {
          return res
            .status(404)
            .send({ error: "Article not found or already liked" });
        }

        res.send({ success: true, message: "Like added successfully" });
      } catch (error) {
        console.error("Error updating like:", error);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    app.get("/categories", async (req, res) => {
      const articles = await articlesCollection
        .find({}, { projection: { category: 1 } })
        .toArray();

      const categoriesSet = new Set();
      articles.forEach((article) => {
        if (article.category) {
          categoriesSet.add(article.category);
        }
      });

      res.send([...categoriesSet]);
    });

    app.get("/comments", async (req, res) => {
      const articleId = req.query.article_id;
      if (!articleId)
        return res.status(400).send({ error: "Missing article_id" });

      try {
        const comments = await commentsCollection
          .find({ article_id: articleId })
          .toArray();
        res.send(comments);
      } catch (err) {
        console.error("Error fetching comments:", err);
        res.status(500).send({ error: "Internal Server Error" });
      }
    });

    app.post("/comments", async (req, res) => {
      const newComment = req.body;

      try {
        const result = await commentsCollection.insertOne(newComment);
        res.send({ ...newComment, _id: result.insertedId });
      } catch (err) {
        console.error("Error posting comment:", err);
        res.status(500).send({ error: "Failed to post comment" });
      }
    });

    app.get("/articles/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await articlesCollection.findOne(query);
      res.send(result);
    });

    app.post("/articles", verifyFirebaseToken, async (req, res) => {
      const newArticle = req.body;

      if (newArticle.author_id !== req.decoded.uid) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      //console.log(newArticle);
      const result = await articlesCollection.insertOne(newArticle);
      res.send(result);
    });

    app.put("/articles/:id", verifyFirebaseToken, async (req, res) => {
      const id = req.params.id;
      const updatedData = req.body;
      if (updatedData.author_id !== req.decoded.uid) {
        return res.status(403).send({ message: "Forbidden access" });
      }
      const filter = { _id: new ObjectId(id) };
      const options = { upsert: true };

      const updatedDoc = {
        $set: updatedData,
      };

      const result = await articlesCollection.updateOne(
        filter,
        updatedDoc,
        options
      );

      res.send(result);
    });

    app.delete("/articles/:id", verifyFirebaseToken, async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };

      const existingArticle = await articlesCollection.findOne(query);
      if (existingArticle.author_id !== req.decoded.uid) {
        return res.status(403).send({ message: "Forbidden access" });
      }

      const result = await articlesCollection.deleteOne(query);
      res.send(result);
    });

    // await client.db("admin").command({ ping: 1 });
    // console.log(
    //   "Pinged your deployment. You successfully connected to MongoDB!"
    // );
  } finally {
    //await client.close();
  }
}
run().catch(console.dir);

app.get("/", (req, res) => {
  res.send("Knowledge platform is cooking");
});

app.listen(port, () => {
  console.log(`knowledge sharing is running on port ${port}`);
});
