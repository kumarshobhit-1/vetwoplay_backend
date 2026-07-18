import { Router } from "express";
import { submitContactForm } from "../controllers/contact.controllers.js";

const router = Router();

router.route("/submit").post(submitContactForm);

export default router;
