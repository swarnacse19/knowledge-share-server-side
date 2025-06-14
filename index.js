const express = require("express");
const cors = require("cors");
require("dotenv").config();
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

async function run() {
  try {
    await client.connect();

    // const articlesCollection = client.db("articleDB").collection("articles");
    const db = client.db("articleDB");
    const articlesCollection = db.collection("articles");
    const commentsCollection = db.collection("comments");

    app.get("/articles", async (req, res) => {
      const { category, uid } = req.query;

      let query = {};
      if (category) {
        query = { category: category };
      }
      if (uid) {
        query = { author_id: uid };
      }

      try {
        const result = await articlesCollection.find(query).toArray();
        res.send(result);
      } catch (error) {
        console.error("Error fetching articles:", error);
      }
    });

    app.patch("/articles/:id/like", async (req, res) => {
      const articleId = req.params.id;
      const { userId } = req.body;

      if (!userId) return res.status(400).send({ error: "Missing userId" });

      try {
        const result = await articlesCollection.findOneAndUpdate(
          { _id: new ObjectId(articleId) },
          { $addToSet: { likes: userId } },
          { returnDocument: "after" } 
        );

        if (!result.value) {
          return res.status(404).send({ error: "Article not found" });
        }

        res.send({ likes: result.value.likes });
      } catch (error) {
        console.error("Error liking article:", error);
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

    app.post("/articles", async (req, res) => {
      const newArticle = req.body;
      //console.log(newArticle);
      const result = await articlesCollection.insertOne(newArticle);
      res.send(result);
    });

    app.put("/articles/:id", async (req, res) => {
      const id = req.params.id;
      const filter = { _id: new ObjectId(id) };
      const options = { upsert: true };
      const updatedData = req.body;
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

    app.delete("/articles/:id", async (req, res) => {
      const id = req.params.id;
      const query = { _id: new ObjectId(id) };
      const result = await articlesCollection.deleteOne(query);
      res.send(result);
    });

    await client.db("admin").command({ ping: 1 });
    console.log(
      "Pinged your deployment. You successfully connected to MongoDB!"
    );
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
