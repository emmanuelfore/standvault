import { Router } from 'express';
import { authMiddleware } from '../middlewares/auth';
import { requireRole } from '../middlewares/rbac';
import { NotificationService } from '../services/notification.services';

const router = Router();

router.use(authMiddleware, requireRole(['BUYER']));

router.get('/mine', async (req: any, res, next) => {
  try {
    // Assuming buyer context uses buyer_id from profile
    const buyerId = req.user.buyerId; 
    if (!buyerId) throw { status: 403, message: 'Not a buyer' };
    const notifications = await NotificationService.getNotifications(buyerId);
    res.json(notifications);
  } catch (err) {
    next(err);
  }
});

router.patch('/read-all', async (req: any, res, next) => {
  try {
    const buyerId = req.user.buyerId;
    if (!buyerId) throw { status: 403, message: 'Not a buyer' };
    const result = await NotificationService.markAllAsRead(buyerId);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

router.patch('/:id/read', async (req: any, res, next) => {
  try {
    const buyerId = req.user.buyerId;
    if (!buyerId) throw { status: 403, message: 'Not a buyer' };
    const notif = await NotificationService.markAsRead(req.params.id, buyerId);
    res.json(notif);
  } catch (err) {
    next(err);
  }
});

export default router;
