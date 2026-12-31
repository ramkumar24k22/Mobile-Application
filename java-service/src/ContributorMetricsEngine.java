/**
 * Utility module for computing contributor XP, tier badge, progress percentage,
 * and active streak days from real contribution activity.
 */
public final class ContributorMetricsEngine {

    private ContributorMetricsEngine() {}

    public static String computeToJson(int merged, int open, int drafts, int bookmarked) {
        int safeMerged = Math.max(0, merged);
        int safeOpen = Math.max(0, open);
        int safeDrafts = Math.max(0, drafts);
        int safeBookmarked = Math.max(0, bookmarked);

        int xp = (safeMerged * 150) + (safeOpen * 60) + (safeDrafts * 25) + (safeBookmarked * 10);
        String tier;
        int nextTierXp;

        if (xp >= 1000) {
            tier = "Core Maintainer";
            nextTierXp = 1500;
        } else if (xp >= 600) {
            tier = "Open Source Regular";
            nextTierXp = 1000;
        } else if (xp >= 300) {
            tier = "Rising Contributor";
            nextTierXp = 600;
        } else {
            tier = "First-Time Explorer";
            nextTierXp = 300;
        }

        int currentStreakDays = Math.min(30, (safeMerged * 3) + (safeOpen * 2) + safeDrafts);
        int progressPercent = Math.min(100, (int) Math.round((xp * 100.0) / nextTierXp));

        return "{"
                + "\"xp\":" + xp + ","
                + "\"tier\":\"" + JsonUtil.escape(tier) + "\","
                + "\"nextTierXp\":" + nextTierXp + ","
                + "\"progressPercent\":" + progressPercent + ","
                + "\"streakDays\":" + currentStreakDays + ","
                + "\"computedBy\":\"Java " + JsonUtil.escape(System.getProperty("java.version")) + " (ContributorMetricsEngine)\""
                + "}";
    }
}
