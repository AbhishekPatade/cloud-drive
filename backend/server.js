const express = require("express");
const multer = require("multer");
const AWS = require("aws-sdk");
const cors = require("cors");

const app = express();
app.use(cors());

AWS.config.update({
  region: "us-east-2",
});

const s3 = new AWS.S3();
const upload = multer({ storage: multer.memoryStorage() });

// ✅ Upload
app.post("/upload", upload.single("file"), async (req, res) => {
  try {
    const key = Date.now() + "-" + req.file.originalname;

    await s3.upload({
      Bucket: "my-file-abhishek-storage",
      Key: key,
      Body: req.file.buffer,
      ContentType: req.file.mimetype,
    }).promise();

    res.json({
      message: "Uploaded",
      key: key,
      url: `https://my-file-abhishek-storage.s3.us-east-2.amazonaws.com/${key}`
    });

  } catch (err) {
    console.error(err);
    res.status(500).send(err.message);
  }
});

// ✅ LIST FILES (IMPORTANT)
app.get("/files", async (req, res) => {
  try {
    const data = await s3.listObjectsV2({
      Bucket: "my-file-abhishek-storage",
    }).promise();

    const files = data.Contents.map(file => ({
      key: file.Key,
      url: `https://my-file-abhishek-storage.s3.us-east-2.amazonaws.com/${file.Key}`
    }));

    res.json(files);

  } catch (err) {
    res.status(500).send(err.message);
  }
});

// ✅ DELETE
app.delete("/delete/:key", async (req, res) => {
  try {
    await s3.deleteObject({
      Bucket: "my-file-abhishek-storage",
      Key: req.params.key,
    }).promise();

    res.send("Deleted");

  } catch (err) {
    res.status(500).send(err.message);
  }
});

// Test
app.get("/", (req, res) => {
  res.send("Server running 🚀");
});

app.listen(3000, "0.0.0.0", () => {
  console.log("Server running on port 3000");
});
