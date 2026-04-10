import { Router, type IRouter } from "express";
import healthRouter from "./health";
import claudeRouter from "./claude";
import yahooRouter from "./yahoo";

const router: IRouter = Router();

router.use(healthRouter);
router.use(claudeRouter);
router.use(yahooRouter);

export default router;
