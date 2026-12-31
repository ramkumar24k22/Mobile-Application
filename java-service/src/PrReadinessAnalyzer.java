import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Utility module for scoring Pull Request readiness, Conventional Commit format,
 * and generating clean branch name suggestions.
 */
public final class PrReadinessAnalyzer {

    private static final Pattern CONVENTIONAL_COMMIT =
            Pattern.compile("^(feat|fix|docs|style|refactor|perf|test|chore)(\\([a-zA-Z0-9_-]+\\))?:\\s+.{5,}");
    private static final Pattern CLEAN_BRANCH =
            Pattern.compile("^(feat|fix|docs|refactor|test|chore)/[a-z0-9][a-z0-9-]{2,}$");
    private static final Pattern TYPE_PREFIX =
            Pattern.compile("^(feat|fix|docs|doc|test|refactor|chore|style)(?:\\([^)]+\\))?[:\\s]+");

    private PrReadinessAnalyzer() {}

    public static String analyzeToJson(String title, String branch, String description, boolean testsAdded, boolean issueLinked) {
        int score = 0;
        List<String> passed = new ArrayList<>();
        List<String> suggestions = new ArrayList<>();

        String safeTitle = title == null ? "" : title.trim();
        String safeBranch = branch == null ? "" : branch.trim();
        String safeDesc = description == null ? "" : description.trim();

        if (CONVENTIONAL_COMMIT.matcher(safeTitle).find()) {
            score += 25;
            passed.add("PR title follows Conventional Commits format");
        } else {
            suggestions.add("Prefix PR title with a type like 'feat:', 'fix:', or 'docs:' followed by a concise summary.");
        }

        if (CLEAN_BRANCH.matcher(safeBranch).find()) {
            score += 20;
            passed.add("Branch name follows clean kebab-case convention");
        } else {
            suggestions.add("Use a descriptive branch name like 'fix/navbar-overflow' or 'docs/setup-guide'.");
        }

        if (safeDesc.length() >= 40) {
            score += 20;
            passed.add("PR description clearly explains the change");
        } else {
            suggestions.add("Expand the PR description (at least 40 characters) explaining what changed and why.");
        }

        if (issueLinked || safeDesc.toLowerCase().contains("fixes #") || safeDesc.toLowerCase().contains("closes #")) {
            score += 20;
            passed.add("Related issue is linked for automatic closing");
        } else {
            suggestions.add("Reference the issue using 'Closes #<id>' so maintainers can link your PR.");
        }

        if (testsAdded) {
            score += 15;
            passed.add("Includes tests or verification steps");
        } else {
            suggestions.add("Add unit tests or document manual verification steps to speed up review.");
        }

        String grade = score >= 90 ? "A+" : score >= 75 ? "A" : score >= 60 ? "B" : score >= 40 ? "C" : "Needs Work";
        String suggestedBranch = buildSuggestedBranch(safeTitle);
        String suggestedCommit = buildSuggestedCommit(safeTitle);

        return "{"
                + "\"score\":" + score + ","
                + "\"grade\":\"" + grade + "\","
                + "\"readyToOpen\":" + (score >= 70) + ","
                + "\"suggestedBranch\":\"" + JsonUtil.escape(suggestedBranch) + "\","
                + "\"suggestedCommit\":\"" + JsonUtil.escape(suggestedCommit) + "\","
                + "\"passed\":" + JsonUtil.toJsonStringArray(passed) + ","
                + "\"suggestions\":" + JsonUtil.toJsonStringArray(suggestions) + ","
                + "\"analyzedBy\":\"Java " + JsonUtil.escape(System.getProperty("java.version")) + " (PrReadinessAnalyzer)\""
                + "}";
    }

    public static String buildSuggestedBranch(String title) {
        String raw = title == null ? "" : title.trim().toLowerCase();
        String prefix = "feat";
        Matcher typeMatcher = TYPE_PREFIX.matcher(raw);
        if (typeMatcher.find()) {
            String t = typeMatcher.group(1);
            if (t.startsWith("doc")) prefix = "docs";
            else if (t.equals("fix") || t.equals("test") || t.equals("refactor") || t.equals("chore") || t.equals("style")) prefix = t;
            raw = raw.substring(typeMatcher.end());
        }

        String clean = raw.replaceAll("[^a-z0-9\\s-]", "").trim().replaceAll("\\s+", "-").replaceAll("-+", "-");
        if (clean.length() > 32) clean = clean.substring(0, 32).replaceAll("-+$", "");
        if (clean.isEmpty()) clean = "my-first-pr";
        return prefix + "/" + clean;
    }

    public static String buildSuggestedCommit(String title) {
        String trimmed = title == null ? "" : title.trim();
        if (trimmed.isEmpty()) return "docs: update contributor guide with setup steps";
        if (CONVENTIONAL_COMMIT.matcher(trimmed).find()) {
            return trimmed;
        }
        String lower = trimmed.toLowerCase();
        String type = lower.contains("fix") || lower.contains("bug") ? "fix"
                : lower.contains("doc") || lower.contains("readme") ? "docs"
                : lower.contains("test") ? "test"
                : "feat";
        return type + ": " + Character.toLowerCase(trimmed.charAt(0)) + trimmed.substring(1);
    }
}
