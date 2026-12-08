/** Routes: URL table for the rates API. */
import { Router } from "express";

import * as controller from "../controllers/ratesController.js";

const router = Router();

router.get("/", controller.listRates); //            GET /api/rates?type=county&min=8&max=8.75
router.get("/lookup", controller.lookupRates); //    GET /api/rates/lookup?name=albany
router.get("/:code", controller.getRate); //         GET /api/rates/0181
router.get("/:code/children", controller.getChildren); // GET /api/rates/4091/children

export default router;
