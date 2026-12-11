import Notification from "../models/Notification";
import { Op } from "sequelize";
import { trNotice } from "../i18n/noticeWords";
import { localeForUserId } from "../util/locale";

class NotificationService {
  /**
   * `message` is the English sentence. It is stored in the language of the person who gets it
   * (English when they chose none); old notices stay as they were written.
   */
  async create(userId: number, message: string, noteId?: number) {
    const text = trNotice(await localeForUserId(userId), message);
    return Notification.create({ userId, message: text, noteId: noteId ?? null });
  }

  async list(userId: number) {
    return Notification.findAll({
      where: { userId },
      order: [["createdAt", "DESC"]],
      limit: 30,
    });
  }

  async unreadCount(userId: number) {
    return Notification.count({
      where: { userId, readAt: { [Op.is]: null } },
    });
  }

  async markRead(id: number, userId: number) {
    const notification = await Notification.findOne({ where: { id, userId } });
    if (!notification) return null;
    if (!notification.readAt) {
      await notification.update({ readAt: new Date() });
    }
    return notification;
  }

  async markAllRead(userId: number) {
    await Notification.update(
      { readAt: new Date() },
      { where: { userId, readAt: { [Op.is]: null } } }
    );
  }
}

export default new NotificationService();
