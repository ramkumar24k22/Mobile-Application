import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;

/**
 * FirstPR Modular Java Backend Utility Microservice.
 * Zero external dependencies (pure JDK 17 HttpServer).
 *
 * Modules:
 *   - JsonUtil                 : JSON parsing and escaping
 *   - PrReadinessAnalyzer      : PR readiness scoring & branch suggestions
 *   - ContributorMetricsEngine : XP, tier, streak & progress computation
 *   - IssueMatchRanker         : Weighted skill-based issue matching
 */
public class FirstPRService {

    private static final int DEFAULT_PORT = 8081;

    public static void main(String[] args) throws IOException {
        int port = DEFAULT_PORT;
        String envPort = System.getenv("JAVA_PORT");
        if (envPort != null && !envPort.isBlank()) {
            try {
                port = Integer.parseInt(envPort.trim());
            } catch (NumberFormatException ignored) {
                port = DEFAULT_PORT;
            }
        }

        HttpServer server = HttpServer.create(new InetSocketAddress("127.0.0.1", port), 0);

        server.createContext("/java/health", FirstPRService::handleHealth);
        server.createContext("/java/analyze-pr", FirstPRService::handleAnalyzePr);
        server.createContext("/java/streak", FirstPRService::handleStreak);
        server.createContext("/java/recommend", FirstPRService::handleRecommend);

        server.setExecutor(null);
        server.start();
        System.out.println("[FirstPR Java Service] Running at http://127.0.0.1:" + port
                + " (Java " + System.getProperty("java.version") + ") with 4 utility modules");
    }

    private static void handleHealth(HttpExchange exchange) throws IOException {
        if (handleCorsPreflight(exchange)) return;
        String json = "{"
                + "\"status\":\"ok\","
                + "\"service\":\"FirstPR Modular Java Utility Engine\","
                + "\"modules\":[\"JsonUtil\",\"PrReadinessAnalyzer\",\"ContributorMetricsEngine\",\"IssueMatchRanker\"],"
                + "\"javaVersion\":\"" + JsonUtil.escape(System.getProperty("java.version")) + "\","
                + "\"timestamp\":\"" + Instant.now().toString() + "\""
                + "}";
        sendJson(exchange, 200, json);
    }

    private static void handleAnalyzePr(HttpExchange exchange) throws IOException {
        if (handleCorsPreflight(exchange)) return;
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body = readBody(exchange);
        String json = PrReadinessAnalyzer.analyzeToJson(
                JsonUtil.extractString(body, "title"),
                JsonUtil.extractString(body, "branch"),
                JsonUtil.extractString(body, "description"),
                JsonUtil.extractBoolean(body, "testsAdded"),
                JsonUtil.extractBoolean(body, "issueLinked")
        );
        sendJson(exchange, 200, json);
    }

    private static void handleStreak(HttpExchange exchange) throws IOException {
        if (handleCorsPreflight(exchange)) return;
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body = readBody(exchange);
        String json = ContributorMetricsEngine.computeToJson(
                JsonUtil.extractInt(body, "merged"),
                JsonUtil.extractInt(body, "open"),
                JsonUtil.extractInt(body, "drafts"),
                JsonUtil.extractInt(body, "bookmarked")
        );
        sendJson(exchange, 200, json);
    }

    private static void handleRecommend(HttpExchange exchange) throws IOException {
        if (handleCorsPreflight(exchange)) return;
        if (!"POST".equalsIgnoreCase(exchange.getRequestMethod())) {
            sendJson(exchange, 405, "{\"error\":\"Method not allowed\"}");
            return;
        }
        String body = readBody(exchange);
        List<String> skills = JsonUtil.extractStringArray(body, "skills");
        List<String> entries = JsonUtil.extractStringArray(body, "issues");
        sendJson(exchange, 200, IssueMatchRanker.rankToJson(skills, entries));
    }

    private static boolean handleCorsPreflight(HttpExchange exchange) throws IOException {
        exchange.getResponseHeaders().set("Access-Control-Allow-Origin", "*");
        exchange.getResponseHeaders().set("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
        exchange.getResponseHeaders().set("Access-Control-Allow-Headers", "Content-Type");
        if ("OPTIONS".equalsIgnoreCase(exchange.getRequestMethod())) {
            exchange.sendResponseHeaders(204, -1);
            exchange.close();
            return true;
        }
        return false;
    }

    private static void sendJson(HttpExchange exchange, int status, String json) throws IOException {
        byte[] bytes = json.getBytes(StandardCharsets.UTF_8);
        exchange.getResponseHeaders().set("Content-Type", "application/json; charset=UTF-8");
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }

    private static String readBody(HttpExchange exchange) throws IOException {
        try (InputStream is = exchange.getRequestBody()) {
            return new String(is.readAllBytes(), StandardCharsets.UTF_8);
        }
    }
}
