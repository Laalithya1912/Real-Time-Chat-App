const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/User");

const router = express.Router();

router.post("/register", async (req, res) => {
  const { username, password, avatar } = req.body;
  const hash = await bcrypt.hash(password, 10);

  await new User({ username, password: hash, avatar }).save();
  res.send("Registered");
});

router.post("/login", async (req, res) => {
  const { username, password } = req.body;

  const user = await User.findOne({ username });
  if (!user) return res.status(400).send("User not found");

  const valid = await bcrypt.compare(password, user.password);
  if (!valid) return res.status(400).send("Wrong password");

  const token = jwt.sign({ username }, "SECRET");

  res.json({ token, username, avatar: user.avatar });
});

module.exports = router;