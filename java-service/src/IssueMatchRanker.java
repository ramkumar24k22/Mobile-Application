import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Utility module for ranking open-source GitHub issues using weighted matching
 * against a student's preferred programming languages and difficulty level.
 */
public final class IssueMatchRanker {

    private IssueMatchRanker() {}

    public static String rankToJson(List<String> skills, List<String> issueEntries) {
        Set<String> lowerSkills = new HashSet<>();
        for (String s : skills) {
            if (s != null && !s.isBlank()) {
                lowerSkills.add(s.trim().toLowerCase());
            }
        }

        List<String[]> scored = new ArrayList<>();
        for (String entry : issueEntries) {
            String[] parts = entry.split("\\|");
            if (parts.length < 3) continue;
            String id = parts[0];
            String lang = parts[1].toLowerCase();
            String diff = parts[2].toLowerCase();

            int matchScore = 50;
            if (lowerSkills.contains(lang) || (lang.contains("react") && lowerSkills.contains("react.js"))) {
                matchScore += 35;
            }
            if ("beginner".equals(diff)) {
                matchScore += 12;
            } else if ("intermediate".equals(diff)) {
                matchScore += 6;
            }
            matchScore = Math.min(99, matchScore);
            scored.add(new String[]{id, String.valueOf(matchScore)});
        }

        scored.sort((a, b) -> Integer.compare(Integer.parseInt(b[1]), Integer.parseInt(a[1])));

        StringBuilder sb = new StringBuilder();
        sb.append("{\"recommendations\":[");
        for (int i = 0; i < scored.size(); i++) {
            if (i > 0) sb.append(",");
            sb.append("{\"id\":\"").append(JsonUtil.escape(scored.get(i)[0]))
              .append("\",\"matchScore\":").append(scored.get(i)[1]).append("}");
        }
        sb.append("],\"computedBy\":\"Java ")
          .append(JsonUtil.escape(System.getProperty("java.version")))
          .append(" (IssueMatchRanker)\"}");
        return sb.toString();
    }
}
