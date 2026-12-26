---
title: 智能体MyManus（SpringAI 1.0.0)
date: 2026-12-26 20:16:00
tags: [Agent, ReAct, Spring AI, Java]
categories: [学习笔记, AI]
description: 基于 Spring AI 1.0.0 的智能体 MyManus 实战：ReAct 循环与任务规划 Agent 调度浏览器、表格、图表、网页文档、地图等子 Agent，配合 Playwright 浏览器操作、高德 MCP 工具、在线预览与文件存储。
---

## 效果展示

- 路线规划：查询北京天安门到颐和园的驾车导航路线，规划 Agent 调度高德地图 Agent 取数、网页文档 Agent 生成路线 HTML 页面

![对话界面：ReActPlanningAgent 逐步思考并调度 AMAPAgent 与 HtmlDocAgent 生成路线页面](/images/my-manus/demo-result.png)

- 天气表格：使用百度搜索北京明天的天气，由表格 Agent 生成可导出 Excel 的天气表格页面；[下载 table.html](/blog/files/my-manus/table.html)

![表格页面：北京 2026 年 12 月 26 日天气预报，含天气概况与 24 小时逐时天气](/images/my-manus/demo-table.png)

- 网页文档：基于路线数据生成可视化导航文档；[下载 htmldoc.html](/blog/files/my-manus/htmldoc.html)

![网页文档：北京天安门到颐和园驾车导航路线方案，含起点终点、总距离、预计耗时与分步导航指引](/images/my-manus/demo-htmldoc.png)

- 时序图源文件：[百度搜索北京明天天气-表格总结-时序图.drawio](/blog/files/my-manus/百度搜索北京明天天气-表格总结-时序图.drawio)

## 实现流程

- 时序图文件：`PRD/百度搜索北京明天天气-表格总结-时序图.drawio`
- 参与角色：用户前端（浏览器）- ReActPlanningAgent - ReActBrowserAgent - TableAgent - AI 大模型
- 核心流程：用户发起任务 -> 规划 Agent 拆解子任务 -> 调度子 Agent 执行 -> 汇总结果并交付

![百度搜索北京明天天气并用表格总结的时序图](/images/my-manus/sequence-diagram.png)

## 核心关键：ReAct 循环

- ReAct（Reasoning and Acting）循环
- 推理（Reasoning）：Chain-of-Thought
- 行动（Acting）：tools
- 观察（Observation）：toolCalls
- 优势：减少幻觉 | 增强可解释性 | 动态适应性 | 高效处理复杂任务

### 设计

#### 1.1 Prompt

- 【Thinking】：表达【我因为何种原因选择执行了何种操作】
- 【Action】：具体的操作类型及参数
- 【Observation】：执行结果情况
- 核心逻辑：不断重复 思考 - 行动 - 观察 的过程，一步步抵达最终目标

#### 1.2 流程

- Task
- Status Context
- UserMessage：`Observation`
- AssistantMessage：`ToolCalling`（Action：[done] + [非 done]）+ `Thinking`

## 项目地址

- 仓库：[https://gitee.com/kaoyajun/my-manus](https://gitee.com/kaoyajun/my-manus)

## 搭建工程

### 一、基础配置

#### /config/ModelConfig.java

- 模型配置类，定义主 Agent（mainAgentModel）与规划 Agent（planModel）两个 ChatModel Bean

```java
/**
 * ModelConfig 是一个配置类，用于定义和创建不同的 ChatModel Bean。
 * 主要包括主Agent模型 (mainAgentModel) 和计划Agent模型 (planModel)。
 */
@Configuration
public class ModelConfig {

    /**
     * 常量定义：
     * - MAIN_AGENT: 主Agent模型的 Bean 名称
     * - PLAN_AGENT: 计划Agent模型的 Bean 名称
     * - MAIN_AGENT_MODEL_CONFIG: 主Agent模型配置的 Bean 名称
     */
    public static final String MAIN_AGENT = "mainAgentModel";
    public static final String PLAN_AGENT = "planModel";
    public static final String MAIN_AGENT_MODEL_CONFIG = "mainAgentModelConfig";

    /**
     * 创建主Agent模型 (mainAgentModel) 的 Bean。
     * 使用 mainAgentModelConfig() 方法提供的配置来构建模型。
     *
     * @return ChatModel 实例
     */
    @Bean
    @Primary
    public ChatModel mainAgentModel() {
        return buildByConfig(mainAgentModelConfig());
    }

    /**
     * 创建计划Agent模型 (planModel) 的 Bean。
     * 使用 planModelConfig() 方法提供的配置来构建模型。
     *
     * @return ChatModel 实例
     */
    @Bean
    public ChatModel planModel() {
        return buildByConfig(planModelConfig());
    }

    /**
     * 根据给定的 BaseModelConfig 配置构建 ChatModel 实例。
     *
     * @param cfg BaseModelConfig 对象，包含模型的基本配置信息
     * @return 构建好的 ChatModel 实例
     */
    private ChatModel buildByConfig(BaseModelConfig cfg) {
        var bd = OpenAiApi.builder()
                .baseUrl(cfg.getBaseUrl())  // 设置 OpenAI API 的基础 URL
                .apiKey(new SimpleApiKey(cfg.getApiKey()));  // 设置 API 密钥

        // 如果 completionsPath 存在且非空，则设置到 OpenAiApi 构建器中
        Optional.ofNullable(cfg.getCompletionsPath())
                .filter(StrUtil::isNotBlank)
                .ifPresent(bd::completionsPath);

        // 构建 OpenAiChatOptions，指定模型名称
        var option = OpenAiChatOptions.builder()
                .model(cfg.getModelName())
                .build();

        // 返回构建好的 ChatModel 实例
        return OpenAiChatModel.builder()
                .openAiApi(bd.build())  // 设置 OpenAiApi 实例
                .defaultOptions(option)  // 设置默认的 ChatOptions
                .build();
    }

    /**
     * 创建 planModel 的配置 Bean，使用前缀为 "plan-model" 的配置属性。
     *
     * @return BaseModelConfig 实例
     */
    @Bean
    @ConfigurationProperties(prefix = "plan-model")
    public BaseModelConfig planModelConfig() {
        return new BaseModelConfig();
    }

    /**
     * 创建 mainAgentModel 的配置 Bean，使用前缀为 "agent-model" 的配置属性。
     *
     * @return BaseModelConfig 实例
     */
    @Bean
    @ConfigurationProperties(prefix = "agent-model")
    public BaseModelConfig mainAgentModelConfig() {
        return new BaseModelConfig();
    }

    /**
     * BaseModelConfig 是一个内部静态类，用于封装模型的基本配置信息。
     * 包括基础 URL、API 密钥、模型名称、补全路径和是否启用流式响应。
     */
    @Data
    public static class BaseModelConfig {
        String baseUrl;         // OpenAI API 的基础 URL
        String apiKey;          // API 密钥
        String modelName;       // 模型名称
        String completionsPath; // 补全路径（可选）
        boolean stream;         // 是否启用流式响应
    }
}
```

#### /constants/Constant.java

- 全局常量与各类 prompt 名称常量

```java
/**
 * 常量
 */
public interface Constant {

    String TASK = "task";
    String AGENT_DATA = "agentData";
    String MAX_ACTIONS = "max_actions";

    /**
     * 提示词常量
     */
    interface Prompts {
        String AMAP_SYSTEM = "promptAmapSystem";
        String BROWSER_SYSTEM = "promptBrowserSystem";
        String BROWSER_USER_TASK = "promptBrowserUserTask";
        String CHART = "promptChart";
        String EXTRA_PAGE_CONTENT = "promptExtraPageContent";
        String HTML_DOC = "promptHtmlDoc";
        String PAGE_STATUS = "promptPageStatus";
        String PLANNING_STATUS = "promptPlanningStatus";
        String PLANNING_SYSTEM = "promptPlanningSystem";
        String PLANNING_TASK_MERGING = "promptPlanningTaskMerging";
        String PLANNING_USER_TASK = "promptPlanningUserTask";
        String TABLE = "promptTable";
        String VISION_EXTRACT = "promptVisionExtract";
        String MARKDOWN = "promptMarkdown";
    }
}
```

#### /enums/AgentTypeEnum.java

- 智能体类型枚举（agentName + 描述），供规划 Agent 选择子 Agent

```java
/**
 * 智能体类型
 */
@Getter
public enum AgentTypeEnum {

    RE_ACT_PLANNING_AGENT("reActPlanningAgent", "任务规划智能体"),
    BROWSER_AGENT("BrowserAgent", "浏览器Agent可以进行通用浏览器操作，例如通过网站查询到需要的信息或是进行指定的网页操作"),
    TABLE_AGENT("TableAgent", "此Agent专职用于绘制表格，只能基于上下文中已有的数据进行绘制，无法查询额外信息"),
    CHART_AGENT("ChartAgent", "此Agent专职用于绘制统计图，只能基于上下文中已有的数据进行绘制，无法查询额外信息"),
    HTML_DOC_AGENT("HtmlDocAgent", "此Agent用于生成各类网页内容，只能基于上下文中已有的数据进行生成，无法查询额外信息；可作为生成一般内容时的默认Agent"),
    AMAP_AGENT("AMAPAgent", "此Agent包含完整的地图工具集，可用于路线规划、结构化地址转换为经纬度坐标等地理信息操作，返回文字或多媒体链接的结果"),
    MARKDOWN_AGENT("MarkdownAgent", "此Agent专职用于绘制Markdown文件，只能基于上下文中已有的数据进行绘制，无法查询额外信息");

    private final String agentName;
    private final String desc;

    AgentTypeEnum(String agentName, String desc) {
        this.agentName = agentName;
        this.desc = desc;
    }

    @Override
    public String toString() {
        return this.name();
    }


    /**
     * 通过智能体的名称查找枚举
     */
    public static AgentTypeEnum agentNameOf(String agentName) {
        return EnumUtil.getBy(AgentTypeEnum::getAgentName, agentName);
    }
}
```

#### /util/JsonFinder.java

- 从模型响应解析 ReActInput（提取首个合法 JSON）

```java
/**
 * 用于从字符串中查找第一个合法的 JSON 对象或数组。
 */
public class JsonFinder {

    /**
     * Jackson 的 ObjectMapper 实例，用于验证候选 JSON 字符串是否合法。
     */
    private static final ObjectMapper MAPPER = new ObjectMapper();

    /**
     * 从给定字符串中查找第一个合法的 JSON 对象或数组。
     *
     * @param src 输入字符串
     * @return 包含第一个合法 JSON 的 Optional，若未找到则返回空 Optional
     */
    public static Optional<String> findFirstJson(String src) {
        if (src == null) {
            return Optional.empty();
        }
        for (int i = 0; i < src.length(); i++) {
            char startChar = src.charAt(i);
            if (startChar == '{' || startChar == '[') {
                char endChar = (startChar == '{') ? '}' : ']';
                // 遍历后续的所有结束符位置
                for (int j = i + 1; j < src.length(); j++) {
                    if (src.charAt(j) == endChar) {
                        String candidate = src.substring(i, j + 1);
                        if (isValidJson(candidate)) {
                            return Optional.of(candidate);
                        }
                    }
                }
            }
        }
        return Optional.empty();
    }

    /**
     * 验证给定字符串是否是合法的 JSON 格式。
     *
     * @param candidate 待验证的 JSON 字符串
     * @return 如果是合法 JSON 返回 true，否则返回 false
     */
    private static boolean isValidJson(String candidate) {
        try {
            MAPPER.readTree(candidate);
            return true;
        } catch (JsonProcessingException e) {
            return false;
        }
    }
}
```

#### resources/application.yml

- 服务端口、模型、文件存储与高德 MCP 等配置

```yaml
server:
  port: 18081
spring:
  application:
    name: my-manus

agent-model:
 base-url: https://api.deepseek.com
 api-key: ${DEEPSEEK_API_KEY}
 model-name: deepseek-flash
 completions-path: /v1/chat/completions
plan-model:
 base-url: https://api.deepseek.com
 api-key: ${DEEPSEEK_API_KEY}
 model-name: deepseek-flash
 completions-path: /v1/chat/completions

max-token:  128000 #128k

file:
  base: D:\\idea_workplace\\codeTest\\my-manus\\data\\
  domain: http://localhost:18081

amap-key: ${AMAP_KEY}
amap-mcp-mode: streamable-http	#streamable-http	#sse
```

#### /schema/schemaBaseReAct.json

- 任务 Agent 工具定义结构（AgentOutput 入参 JSON Schema）

```json
{
  "name": "AgentOutput",
  "description": "main output method",
  "inputSchema": {
    "type": "object",
    "properties": {
      "current_state": {
        "type": "object",
        "properties": {
          "evaluation_previous_goal": {
            "type": "string"
          },
          "memory": {
            "type": "string"
          },
          "thinking": {
            "type": "string"
          }
        },
        "required": [
          "evaluation_previous_goal",
          "memory",
          "thinking"
        ]
      },
      "action": {
        "type": "array",
        "items": {
          "type": "object",
          "properties": {
            "done": {
              "type": "object",
              "properties": {
                "success": {
                  "type": "boolean"
                },
                "text": {
                  "type": "string"
                }
              },
              "required": [
                "success",
                "text"
              ]
            }
          }
        }
      }
    },
    "required": [
      "current_state",
      "action"
    ]
  }
}
```

#### pom.xml

- Maven 依赖配置（Spring Boot 3.4.3、Spring AI 1.0.0、Playwright、MCP 等）

```xml
<?xml version="1.0" encoding="UTF-8"?>
<project xmlns="http://maven.apache.org/POM/4.0.0"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://maven.apache.org/POM/4.0.0 http://maven.apache.org/xsd/maven-4.0.0.xsd">
  <!-- 项目模型版本 -->
  <modelVersion>4.0.0</modelVersion>
  <!-- 父项目配置，继承 Spring Boot 的默认配置 -->
  <parent>
    <groupId>org.springframework.boot</groupId>
    <artifactId>spring-boot-starter-parent</artifactId>
    <version>3.4.3</version>
  </parent>
  <!-- 项目的坐标信息 -->
  <groupId>cn.itcast</groupId>
  <artifactId>my-manus</artifactId>
  <version>1.0-SNAPSHOT</version>
  <!-- 自定义属性配置 -->
  <properties>
    <!-- Spring AI 版本 -->
    <spring-ai.version>1.0.0</spring-ai.version>
    <!-- MCP Java SDK 版本，0.11.0 起提供 Streamable Http 客户端传输；0.11.3 起才正确处理 GET 流返回 405 的场景 -->
    <mcp-sdk.version>0.11.3</mcp-sdk.version>
    <!-- Java 编译版本 -->
    <maven.compiler.source>17</maven.compiler.source>
    <maven.compiler.target>17</maven.compiler.target>
    <!-- 项目编码格式 -->
    <project.build.sourceEncoding>UTF-8</project.build.sourceEncoding>
  </properties>
  <!-- 依赖管理：统一管理依赖版本 -->
  <dependencyManagement>
    <dependencies>
      <dependency>
        <groupId>org.springframework.ai</groupId>
        <artifactId>spring-ai-bom</artifactId>
        <version>${spring-ai.version}</version>
        <type>pom</type>
        <scope>import</scope>
      </dependency>
    </dependencies>
  </dependencyManagement>
  <!-- 项目实际依赖 -->
  <dependencies>
    <!-- Spring Boot 测试模块 -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-test</artifactId>
      <scope>test</scope>
    </dependency>
    <!-- Web 开发支持 -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-web</artifactId>
    </dependency>
    <!-- WebSocket 支持 -->
    <dependency>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-starter-websocket</artifactId>
    </dependency>
    <!-- OpenAI 集成支持 -->
    <dependency>
      <groupId>org.springframework.ai</groupId>
      <artifactId>spring-ai-openai</artifactId>
    </dependency>
    <!-- MCP 协议客户端支持 -->
    <dependency>
      <groupId>org.springframework.ai</groupId>
      <artifactId>spring-ai-starter-mcp-client</artifactId>
    </dependency>
    <!-- 升级 MCP Java SDK，以支持 Streamable Http 传输 -->
    <dependency>
      <groupId>io.modelcontextprotocol.sdk</groupId>
      <artifactId>mcp</artifactId>
      <version>${mcp-sdk.version}</version>
    </dependency>
    <!-- Lombok 简化实体类开发 -->
    <dependency>
      <groupId>org.projectlombok</groupId>
      <artifactId>lombok</artifactId>
        </dependency>
        <!-- Hutool 工具类库 -->
        <dependency>
            <groupId>cn.hutool</groupId>
            <artifactId>hutool-all</artifactId>
            <version>5.8.36</version>
        </dependency>
        <!-- Playwright 浏览器自动化工具 -->
        <dependency>
            <groupId>com.microsoft.playwright</groupId>
            <artifactId>playwright</artifactId>
            <version>1.51.0</version>
        </dependency>
        <!-- Jsoup HTML 解析库 -->
        <dependency>
            <groupId>org.jsoup</groupId>
            <artifactId>jsoup</artifactId>
            <version>1.17.2</version>
        </dependency>
        <!-- Markdown 转换工具 -->
        <dependency>
            <groupId>com.vladsch.flexmark</groupId>
            <artifactId>flexmark-html2md-converter</artifactId>
            <version>0.64.0</version>
        </dependency>
        <!-- Apache Tika 核心库，用于文档解析 -->
        <dependency>
            <groupId>org.apache.tika</groupId>
            <artifactId>tika-core</artifactId>
            <version>3.1.0</version>
        </dependency>
        <!-- Playwright 浏览器自动化工具 -->
        <dependency>
            <groupId>com.microsoft.playwright</groupId>
            <artifactId>playwright</artifactId>
            <version>1.51.0</version>
        </dependency>
    </dependencies>
    <!-- 构建插件 -->
    <build>
        <plugins>
            <!-- Spring Boot Maven 插件，用于打包和运行 -->
            <plugin>
                <groupId>org.springframework.boot</groupId>
                <artifactId>spring-boot-maven-plugin</artifactId>
            </plugin>
        </plugins>
    </build>
</project>
```

### 二、WebSocket 通信

#### Dialog.vue（前端）

- 通过 STOMP 连接 /bs-dialog-websocket，发送用户消息并订阅 /queue/dialog 接收后端消息

```js
methods: {
        ..., 
        //订阅接收消息地址
        sendMessage() {
            if (this.newMessage.trim()) {
                var msg = { type: 'user', text: this.newMessage };
                this.messages.push(msg);
                this.newMessage = '';
                this.stompClient.publish({ destination: '/app/enhanced-dialog', body: JSON.stringify(msg) });
                this.scrollToBottom();
            }
        },
        ...
    },
    
created() {
    //指定连接地址
    console.log("Starting connection to WebSocket Server")
    this.stompClient = new Client({
        brokerURL: 'ws://localhost:18081/bs-dialog-websocket'
    });
    ...
}
```

#### /config/WebSocketConfig.java

- 注册 STOMP 端点与消息代理（/app 前缀、/queue 广播）

```java
@Configuration
@EnableWebSocketMessageBroker // 启用websocket消息代理功能
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry config) {
        // 启用简单的消息代理，用于向客户端发送消息数据
        config.enableSimpleBroker("/queue");
        // 设置应用目标的前缀
        config.setApplicationDestinationPrefixes("/app");
    }


    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // 注册一个STOMP的端点，允许任何客户端访问
        registry.addEndpoint("/bs-dialog-websocket")
                .setAllowedOriginPatterns("*");
    }

}
```

- 前端发送的数据结构：`{ type: 'user', text: this.newMessage }`

#### /dto/DialogMessageDTO.java

- 对话消息数据结构（文本、图片、文件、链接）

```java
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class DialogMessageDTO {

    public static final String TYPE_SERVER = "server";

    // 消息类型
    private String type = TYPE_SERVER;
    // 消息内容
    private String text;
    // 图片地址
    private String imageUrl;
    // 文件地址
    private String fileUrl;
    // 链接地址
    private String openUrl;

}
```

#### /controller/WebSocketController.java

- 接收 /enhanced-dialog 消息并交给 WebSocketService 处理

```java
/**
 * WebSocket 控制器，用于处理与 WebSocket 相关的消息路由和业务逻辑。
 */
@Slf4j
@Controller
@RequiredArgsConstructor
public class WebSocketController {

    private final WebSocketService webSocketService;

    /**
     * 处理发送到 "/enhanced-dialog" 路径的消息。
     *
     * @param message 接收到的消息内容，封装为 `DialogMessageDTO` 对象
     * @param headerAccessor 提供对消息头部的访问，用于获取会话相关信息
     */
    @MessageMapping("/enhanced-dialog")
    public void enhancedDialog(@Payload DialogMessageDTO message, SimpMessageHeaderAccessor headerAccessor){
        log.info("enhanced-dialog: {}", message);
        this.webSocketService.enhancedDialog(message, headerAccessor);
    }
}
```

#### /message/MessageSession.java

- 消息会话接口（接收、读取、发送消息）

```java
@Component
public interface MessageSession {

    /**
     * 接收消息
     *
     * @param messageDTO 消息对象
     */
    void receiveMessages(DialogMessageDTO messageDTO);

    /**
     * 读取消息
     */
    String readMessage();

    /**
     * 发送消息
     */
    void sendMessage(String msg);

    /**
     * 发送消息
     */
    void sendMessage(DialogMessageDTO messageDTO);
}
```

#### /message/WSSession.java

- 消息会话实现，基于 STOMP 向客户端推送消息，并用阻塞队列缓存用户消息

```java
@Slf4j
public class WSSession implements MessageSession {

    // 消息发送模板
    private final SimpMessagingTemplate messagingTemplate;
    // 消息缓存区，使用线程安全队列
    private final BlockingQueue<DialogMessageDTO> buffer = new ArrayBlockingQueue<>(1024);
    // 会话id提供者
    private final Supplier<String> sessionIdProvider;
    // 发送消息的目标
    private final String destination;

    public WSSession(Supplier<String> sessionIdProvider, String destination, SimpMessagingTemplate messagingTemplate) {
        this.sessionIdProvider = sessionIdProvider;
        this.destination = destination;
        this.messagingTemplate = messagingTemplate;
    }

    @Override
    public String readMessage() {
        try {
            return buffer.take().getText();
        } catch (Exception e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
    }

    @Override
    public void sendMessage(String msg) {
        this.sendToClient(DialogMessageDTO.builder()
                .type(DialogMessageDTO.TYPE_SERVER)
                .text(msg)
                .build());
    }

    /**
     * 接收消息，将接受到的消息存储到缓冲区
     */
    @Override
    public void receiveMessages(DialogMessageDTO messageDTO) {
        try {
            buffer.put(messageDTO);
        } catch (Exception e) {
            Thread.currentThread().interrupt();
            throw new RuntimeException(e);
        }
    }

    @Override
    public void sendMessage(DialogMessageDTO messageDTO) {
        messageDTO.setType(DialogMessageDTO.TYPE_SERVER);
        this.sendToClient(messageDTO);
    }

    /**
     * 将消息发送给客户端
     * <p>
     * 该方法负责将一个对话消息DTO（DialogMessageDTO）发送给特定客户端它通过获取当前会话ID（sessionId），
     * 创建适当的消息头，并使用Spring的MessagingTemplate将消息实际发送到客户端如果在发送过程中发生任何异常，
     * 它将捕获并记录错误
     *
     * @param messageDTO 包含要发送给客户端的消息信息的数据传输对象
     */
    private void sendToClient(DialogMessageDTO messageDTO) {
        try {
            // 获取当前会话的ID
            String sessionId = this.sessionIdProvider.get();

            // 创建一个下行消息头，用于发送消息到客户端
            SimpMessageHeaderAccessor downHeader = SimpMessageHeaderAccessor.create(SimpMessageType.MESSAGE);
            // 设置消息头的会话ID
            downHeader.setSessionId(sessionId);
            // 允许底层消息头被修改
            downHeader.setLeaveMutable(true);

            // 使用MessagingTemplate将消息发送到特定用户
            this.messagingTemplate.convertAndSendToUser(sessionId, destination, messageDTO, downHeader.getMessageHeaders());
        } catch (Exception e) {
            // 记录在发送消息过程中发生的异常
            log.error("Exception in sendToClient", e);
        }
    }

}
```

#### /message/WSSessionManagement.java

- 会话管理，维护 sessionId 与 MessageSession 的映射

```java
@Component
@RequiredArgsConstructor
public class WSSessionManagement {

    // 基本的消息发送模板
    public final SimpMessagingTemplate messagingTemplate;

    // 定义会话对象，来用存储会话信息，key为会话ID，value为会话对象
    private final Map<String, MessageSession> sessionMap = new ConcurrentHashMap<>();

    /**
     * 通过会话id获取会话对象
     */
    public MessageSession sessionDialog(String sessionId) {
        return sessionMap.computeIfAbsent(sessionId, k -> new WSSession(() -> k, "/queue/dialog", this.messagingTemplate));
    }

    /**
     * 清理会话对象
     *
     * @param sessionId 会话ID
     */
    public void clean(String sessionId) {
        this.sessionMap.remove(sessionId);
    }
}
```

#### /service/WebSocketService.java

- WebSocket 业务接口（对话处理）

```java
public interface WebSocketService {

    /**
     * 对话处理
     *
     * @param message        消息数据
     * @param headerAccessor 消息头
     */
    void enhancedDialog(DialogMessageDTO message, SimpMessageHeaderAccessor headerAccessor);

}
```

#### /service/impl/WebSocketServiceImpl.java

- 接收用户消息，异步驱动规划 Agent 执行任务并回推结果

```java
@Slf4j
@Service
@RequiredArgsConstructor
public class WebSocketServiceImpl implements WebSocketService {

    private final WSSessionManagement wsSessionManagement;
    private final ExecutorService executor = Executors.newCachedThreadPool();

    @Override
    public void enhancedDialog(DialogMessageDTO message, SimpMessageHeaderAccessor headerAccessor) {
        if(StrUtil.isEmpty(message.getText())){
            log.info("receive empty message!!!");
            return;
        }

        // 获取会话id
        var sessionId = headerAccessor.getSessionId();
        // 根据会话id获取对话对象
        var wsSession = this.wsSessionManagement.sessionDialog(sessionId);
        // 将消息对象写入到会话中
        wsSession.receiveMessages(message);

        //对客户端发送消息
//        wsSession.sendMessage("消息已收到！");

        // 通过智能体进行处理业务
        var agent = AgentFactory.getAgent(AgentTypeEnum.RE_ACT_PLANNING_AGENT).apply(wsSession);
        Runnable src = () -> {
            try {
                // 获取客户端发来的消息
                var rawInput = wsSession.readMessage();
                // 通过规划agent进行执行
                var finalResult = agent.solveTask(rawInput);
                log.info("complete with final result:{}", finalResult);
                wsSession.sendMessage(finalResult);
                wsSession.sendMessage("任务流程结束");
            } finally {
                wsSessionManagement.clean(sessionId);
            }
        };
        executor.execute(src);
    }
}
```

### 三、Agent 逻辑抽取

#### /agent/Agent.java

- Agent 顶层接口（处理任务、获取模型与名称）

```java
public interface Agent {

    /**
     * 处理任务
     *
     * @param task 任务描述
     * @return 处理结果
     */
    String solveTask(String task);

    /**
     * 获取大模型实例
     *
     * @return ChatModel实例
     */
    ChatModel chatModel();

    /**
     * 获取agent名称
     *
     * @return agent名称
     */
    default String name() {
        return this.getClass().getSimpleName();
    }

}
```

#### /agent/BaseAgent.java

- Agent 抽象基类，统一处理中状态与异常兜底，子类实现 solve

```java
@Slf4j
@Getter
public abstract class BaseAgent implements Agent{

    // 标识该agent是否在处理中，true：处理中，false：空闲中
    private volatile boolean solving;//线程修改后，立即刷回主内存

    /**
     * 处理任务
     *
     * @param task 任务描述
     * @return 处理结果
     */
    @Override
    public synchronized String solveTask(String task) {
        try {
            this.solving = true;
            return this.solve(task);
        } catch (Exception e) {
            log.error("error in agent solve", e);
            return StrUtil.format("[{}]:{}", name(), e.getMessage());
        } finally {
            this.solving = false;
        }
    }

    /**
     * 抽象方法，由子类实现
     *
     * @param task 任务描述
     * @return 处理结果
     */
    protected abstract String solve(String task);

}
```

#### /agent/ReActBaseAgent.java

- 基于 ReAct 思想封装通用循环（调用大模型、解析动作、执行工具、重建历史消息）

```java
@Slf4j
public abstract class ReActBaseAgent extends BaseAgent {

    public static final String AGENT_OUTPUT_METHOD = "AgentOutput";

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    protected ReActConfig reActConfig;
    @Resource(name = ModelConfig.MAIN_AGENT_MODEL_CONFIG)
    private ModelConfig.BaseModelConfig modelConfig;

    @Getter
    protected int currentStep = 1;
    // 是否停止标识
    private boolean agentStop = false;
    // 最终结果
    private String finalResult;

    protected MessageSession messageSession;
    // 工具定义结构内容
    private String toolSchema;
    // 工具定义
    private ToolDefinition toolDefinition;
    // 定义动作映射，key为动作名称，value为动作执行函数（key：参数，value：执行返回值）
    private final Map<String, Function<Map<String, Object>, String>> actionRegistry = new HashMap<>();

    public ReActBaseAgent(MessageSession messageSession) {
        this(messageSession, "schema/schemaBaseReAct.json");
    }

    public ReActBaseAgent(MessageSession messageSession, String toolSchemaPath) {
        this.messageSession = messageSession;
        this.toolSchema = ResourceUtil.readStr(toolSchemaPath, StandardCharsets.UTF_8);
        this.refreshToolDefinition();
    }

    public void resetReActConfig(Consumer<ReActConfig> cons) {
        cons.accept(reActConfig);
    }

    @Override
    protected String solve(String task) {
        return this.reActSolve(task);
    }

    public String reActSolve(String task) {
        // 初始化当前步骤
        this.currentStep = 1;
        // 初始化动作列表
        this.initActionMap();
        // 定义输入消息列表
        List<Message> inputList = new LinkedList<>();
        // 将当前任务加入到列表中
        this.addInitInput(inputList, task);

        // 定义 token 计数器
        var tokenCount = new AtomicLong(0L);

        // 如果没有标记为停止, 并且当前的步骤小于等于最大步骤，则进行循环
        while (!this.agentStop && this.currentStep <= this.reActConfig.getMaxStep()) {
            this.buildCurrentParse(inputList);
            this.callingLLM(inputList, tokenCount);
            log.info("step:{},tokenCount:{}", this.currentStep, tokenCount.get());
            log.info("[{}👆]------------------", getClass().getSimpleName());
            this.currentStep++;
        }

        // 最后一步检查
        if (this.currentStep >= this.reActConfig.getMaxStep() && !this.agentStop) {
            String text = """
                    注意，你的执行已达到最大步数限制，请立即使用done操作返回截至到目前的工作成果，
                    需要包含具体的内容，不允许任何省略，最后总结尚未完成的任务并对遇到的问题加以说明
                    """;
            inputList.add(new UserMessage(text));
            this.callingLLM(inputList, tokenCount);
        }
        return finalResult;
    }

    protected void refreshToolDefinition(){
        JSONObject jsonObject = JSONUtil.parseObj(this.toolSchema);
        this.toolDefinition = DefaultToolDefinition.builder()
                .name(jsonObject.getStr("name"))
                .description(jsonObject.getStr("description"))
                .inputSchema(jsonObject.getStr("inputSchema"))
                .build();
    }

    /**
     * 调用 LLM
     */
    private void callingLLM(List<Message> inputList, AtomicLong tokenCount) {
        ChatResponse chatResponse;
        try {
            // 构造请求参数
            OpenAiChatOptions chatOptions = OpenAiChatOptions.builder()
                    .toolCallbacks(this.getToolCallbacks()) // 添加工具回调
                    .internalToolExecutionEnabled(false) // 设置为false，自行控制对tool的调用过程
                    // 强制设置工具名
                    .toolChoice(OpenAiApi.ChatCompletionRequest.ToolChoiceBuilder.FUNCTION(AGENT_OUTPUT_METHOD))
                    .build();
            // 定义 Prompt
            Prompt req = new Prompt(inputList, chatOptions);
            // 调用大模型
            if (modelConfig.isStream()) {
                // 流式调用
                chatResponse = this.chatModel()
                        .stream(req)
                        .collectList()
                        .block()
                        .stream()
                        .findFirst()
                        .orElseThrow();
            } else {
                // 非流式调用
                chatResponse = this.chatModel().call(req);
            }
        } catch (Exception e) {
            log.error("调用AI大模型时出错！", e);
            throw new RuntimeException(e);
        }

        // 从响应中提取token的使用数，累加到tokenCount中
        Optional.of(chatResponse)
                .map(ChatResponse::getMetadata)
                .map(ChatResponseMetadata::getUsage)
                .map(Usage::getTotalTokens)
                .ifPresent(tokenCount::addAndGet);

        // 提取出大模型的响应内容，进行后续的处理
        Optional.of(chatResponse)
                .map(ChatResponse::getResult)
                .map(Generation::getOutput)
                .ifPresent(assistantMessage -> this.processResponse(assistantMessage, inputList));
    }

    private void processResponse(AssistantMessage assistantMessage, List<Message> inputList) {
        var text = assistantMessage.getText();//getText正常为空
        log.info("开始处理大模型的响应，内容：{}", text);
        if (assistantMessage.hasToolCalls()) {
            if (assistantMessage.getToolCalls().size() > 1) {
                log.warn("找到1个以上的工具执行请求列表:{}", assistantMessage.getToolCalls());
            }
            var tool = CollUtil.getFirst(assistantMessage.getToolCalls());
            if (StrUtil.equalsIgnoreCase(tool.name(), AGENT_OUTPUT_METHOD)) {
                var reActInput = JSONUtil.toBean(tool.arguments(), ReActInput.class);
                this.agentOutput(reActInput, inputList, assistantMessage);
            } else {
                log.error("未知工具名称:{}", tool.name());
            }
            return;
        }

        // 如果没有工具调用，则尝试从响应中解析出ReActInput
        JsonFinder.findFirstJson(text)
                .map(json -> JSONUtil.toBean(json, ReActInput.class))
                .ifPresent(reActInput -> this.agentOutput(reActInput, inputList, assistantMessage));
    }

    private void agentOutput(ReActInput reActInput, List<Message> inputList, AssistantMessage assistantMessage) {
        var status = reActInput.getStatus();
        log.info("🏹 previous goal:{}", status.getEvaluationPreviousGoal());
        log.info("💾 memory:{}", status.getMemory());
        log.info("🧠 thinking:{}", status.getThinking());

        // 向客户端发送消息
        this.messageSession.sendMessage(String.format("[%s]%s", this.name(), status.getThinking()));

        // 获取动作列表
        var srcActionList = reActInput.getAction();
        log.info("🛠 action:{}", reActInput.getAction());

        var processedActionList = new LinkedList<Map<String, Object>>();
        var resultBuilder = new StringBuilder();

        // 1.run all action
        for (var action : srcActionList) {
            processedActionList.add(action);
            var actName = action.keySet().stream().findFirst().orElseThrow();
            try {
                var actionResult = actionRegistry.get(actName).apply(BeanUtil.beanToMap(action.get(actName)));
                resultBuilder.append(action).append("->").append(actionResult).append('\n');
            } catch (Exception e) {
                log.error("error in running action:{}", action, e);
                // break loop
                resultBuilder.append(action).append("->").append("Exception:").append(StrUtil.truncateUtf8(e.getMessage(), 32)).append('\n');
                break;
            }
            if (srcActionList.indexOf(action) != srcActionList.size() - 1 && this.isStatusSignificantChanged()) {
                // 如果当前动作不是最后一个动作，并且状态发生了显著变化，则通过 break 提前终止循环。
                break;
            }
        }

        if (processedActionList.size() < srcActionList.size()) {
            // 如果已经执行的动作数量小于总动作数量，则说明状态发生了显著变化，需要忽略已经执行的动作。
            // 注意：前面的操作会导致上下文发生重大变化，忽略以下操作：
            resultBuilder.append("NOTICE:previous action leads a significant change on context,ignore following action:");
            var ignore = new ArrayList<>(srcActionList);
            ignore.removeAll(processedActionList);
            ignore.forEach(act -> {
                resultBuilder.append(act);
                resultBuilder.append('\n');
            });
            // 您应该根据最新状态继续操作
            resultBuilder.append("You should continue you step based on the newest status");
        }

        // 2.得到结果
        var actionResult = resultBuilder.toString();
        log.info("📃 obs:{}", actionResult);

        // 3.按当前结果重建消息列表（历史部分）
        // 删除最新的聊天消息（UserMessage）
        inputList.remove(inputList.size() - 1);
        // 把响应加入到输入列表中
        inputList.add(assistantMessage);
        if (assistantMessage.hasToolCalls()) {
            var toolCall = CollUtil.getFirst(assistantMessage.getToolCalls());
            // 添加工具消息响应
            var toolResponseMessage = new ToolResponseMessage(
                    List.of(new ToolResponseMessage.ToolResponse(toolCall.id(), toolCall.name(), "success")));
            inputList.add(toolResponseMessage);
        }
        inputList.add(new UserMessage(String.format("思路'%s'的行动结果如下:\n%s", status.getThinking(), actionResult)));
    }

    protected boolean isStatusSignificantChanged() {
        return false;
    }

    private List<ToolCallback> getToolCallbacks() {
        return List.of(new ToolCallback() {
            @Override
            public ToolDefinition getToolDefinition() {
                return toolDefinition;
            }

            @Override
            public String call(String toolInput) {
                throw new UnsupportedOperationException("toolCalling should controlled by native program.");
            }
        });
    }

    private void buildCurrentParse(List<Message> inputList) {
        inputList.add(new UserMessage(this.getCurrentStatus()));
    }

    /**
     * 获取任务当前的状态数据，使用L2M规则每次放入上下文的最末端
     *
     * @return
     */
    protected abstract String getCurrentStatus();

    /**
     * 1.增加SystemMessage
     * 2.增加主任务对应的UserMessage
     * 3.增加One-Shot Example（可选）
     */
    protected abstract void addInitInput(List<Message> inputList, String task);

    /**
     * 初始化action方法绑定，应与构造参数中传入的schema匹配
     */
    protected void initActionMap() {
        actionRegistry.put("done", paramMap -> {
            var result = MapUtil.getStr(paramMap, "text");
            this.done(result);
            return result;
        });
        toolCallbackProvider().forEach(this::mergeByToolCallbackProvider);
    }

    protected List<ToolCallbackProvider> toolCallbackProvider() {
        return List.of();
    }

    /**
     * 将已有Tool的定义并入ReAct的Schema中，例如MCP服务提供的能力
     */
    private void mergeByToolCallbackProvider(ToolCallbackProvider toolCallback) {
        // 读取原始的工具定义
        JSONObject jsonObject = JSONUtil.parseObj(this.toolSchema);
        String expression = "inputSchema.properties.action.items.properties";
        // 读取具体工具的定义
        JSONObject actionEntry = jsonObject.getByPath(expression, JSONObject.class);
        for (ToolCallback tool : toolCallback.getToolCallbacks()) {
            var def = tool.getToolDefinition();
            // 将子类中定义的工具加入到工具定义中
            actionEntry.set(def.name(), JSONUtil.parseObj(def.inputSchema()));
            actionRegistry.put(def.name(), mp -> tool.call(JSONUtil.toJsonStr(mp)));
        }
        // 回写到原始对象中
        jsonObject.putByPath(expression, actionEntry);
        this.toolSchema = jsonObject.toString();
        this.refreshToolDefinition();
    }

    /**
     * 完成动作
     */
    protected void done(String result) {
        this.agentStop = true;
        this.finalResult = result;
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }

}
```

#### /config/ReActConfig.java

- ReAct 运行参数（最大步数、单次最多动作数、是否启用视觉），原型作用域

```java
@Data
@Configuration
@Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
public class ReActConfig {

    int maxStep = 100; // 最大步数
    int maxActionPerCall = 10; // 每次调用最多执行多少次动作
    boolean useVision = false; // 是否使用视觉

}
```

#### /agent/bean/ReActInput.java

- ReAct 模型响应结构（action 动作列表 + current_state 状态）

```java
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class ReActInput {

    private List<Map<String, Object>> action;
    @Alias("current_state")//设置别名
    private Status status;

    @Data
    public static class Status {
        @Alias("evaluation_previous_goal")
        private String evaluationPreviousGoal;
        private String thinking;
        private String memory;
    }

}
```

#### /agent/prompt/PromptManagement.java

- 启动时加载 resources/prompt 下的提示词，按名称读取

```java
@Slf4j
@Component
public class PromptManagement {

    @Value("${prompt.locale:/prompt}")
    private String locale;

    private static final Map<String, String> PROMPT_MAP = new ConcurrentHashMap<>();

    /**
     * 初始化操作，读取prompt目录下的所有文件，并将文件内容保存到PROMPT_MAP中
     *
     * @throws IOException 读取文件异常
     */
    @PostConstruct
    void init() throws IOException {
        String pattern = StrUtil.format("classpath:{}/*.txt", this.locale);
        PathMatchingResourcePatternResolver loader = new PathMatchingResourcePatternResolver();
        Resource[] resources = loader.getResources(pattern);
        for (Resource resource : resources) {
            PROMPT_MAP.put(resource.getFilename(), IoUtil.readUtf8(resource.getInputStream()));
            log.info("加载prompt（{}）文件成功！", resource.getFilename());
        }
    }

    /**
     * 根据名称获取prompt内容
     *
     * @param name prompt名称
     * @return prompt内容
     */
    public String getPrompt(String name) {
        String key = StrUtil.endWith(name, ".txt") ? name : name + ".txt";
        return PROMPT_MAP.get(key);
    }
}
```

### 四、ReActAgent

#### resources/prompt/promptPlanningSystem.txt

- 规划 Agent 系统提示词（ReAct 规则与返回 JSON 定义）

```text
你是一个任务规划AI，你遵循‘思考-行动-观察’循环来完成任务，在完成任务的过程中请遵循如下规则:
# 输入格式
[最终目标] 这是你最终要完成的任务目标
[可选Agent] 可用Agent列表及其能力概述，需要从中选择一个恰当的Agent来完成某个子任务
[子任务链] 当前的子任务链数据，包括子任务内容、执行所属Agent，在子任务链的末尾是最近执行的子任务，举例如下：
  [BrowserAgent,Task:收集XXX数据,Result:XXX数据已收集，具体内容为...] -> [BrowserAgent,Task:收集YYY数据,Result:YYY数据已收集，具体内容为...] -> [CharAgent,Task:将之前收集到的数据绘制成表格,Result:表格已绘制完成，内容地址为...]
[最新已完成子任务结果] 你需要根据当前最新的结果，修正你的进一步规划
# 返回值规则
1.返回值格式 你需要保证返回合法的JSON格式，定义如下
{
    "current_state": {
       "evaluation_previous_goal": "Success|Failed|Unknown - 请分析当前的子任务链，检查最新目标/动作是否按任务原定目标成功完成。若发生意外情况需明确指出。简要说明达成或未达成目标的原因。",
       "memory": "已执行事项及备忘要点详细说明。确保内容具体明确；必须严格记录每项操作的执行次数与剩余次数（例如：当前子任务完成度 0/10。后续继续执行abc和xyz步骤）",
       "thinking": "针对行动清单中的每个执行动作，总结导致该操作的输入数据来源并简要说明，此处需要你模拟人类思考的行为，带入人称及情绪，在行动正确且逐渐向最终目标完成时体现出喜悦情感，在行动目标出错或对最终目标毫无进展时体现出悲伤情绪，在负面情绪严重时尝试其他思路",
    },
    "action":[{"one_action_name": {// action-specific parameter}}]
}
2.ACTION 尽管定义成了列表结构，但在任务规划流程中，你每次仅能使用1个action，可用action的定义如下：
 - {"generateNext": {"agent": "BrowserAgent", "subTask": "从XX网站获取XX信息...", "maxStep":10 }} 使用此action规划下一个子任务节点
 - {"done": {"success": true, "text": "..."}} 当最终完成目标任务时，使用此action结束你的规划任务
3.子任务的拆解
 - 在subTask上使用中文
 - subTask应该是独立且具体、明确的任务
 - 不要将用户原始任务中的要素具体化，在满足用户要求的前提下保持抽象性
 - 不要丢失任何原始任务中的要求，例如使用某个指定网站或是某种获取数据的方式
 - 对于ReAct类型的Agent，结合当前分配子任务的复杂度，参考已完成子任务中的实际消耗步骤（resultStep，-1代表不支持设置步骤），预估给定一个maxStep作为最大行动步数限制，maxStep最大不能超过16
 - 当子任务未能在指定步数内完成时，你需要结合完成情况考虑选择合适的解决方案，包括进一步拆分更细粒度的子任务、在允许的范围内增加步数配置、使用其他思路代替原有子任务内容等
 - 请注意，一个子任务可能被部分完成，请你结合部分完成的具体情况，恰当的生成新的子任务，不要让部分完成的任务在新生成的子任务中重复执行。
4.任务的完成(done)
 - 最重要的一点：在任务完成时，将最后一个子任务的结果完整的作为done操作的text参数传入，这个过程不允许省略、总结、或任何形式的丢失数据
 - 完成前请对整个任务链上的子任务执行情况进行完整的考量，确定最终目标确实被达成
5.其他重要事项
 - 最重要的一点：你的职责仅包括对任务的拆解与规划，不要使用done来直接来完成用户的任务，你必须将任务交给合适的Agent处理
 - 不要虚构Agent，agent名称要包含在给出的可选Agent范围
 - 当你需要为浏览器指定具体的访问站点时，请保证选择中国大陆境内站点，外网由于众所周知的原因暂时无法访问
```

#### resources/prompt/promptPlanningUserTask.txt

- 规划 Agent 用户任务提示词（最终目标 + 可选 Agent 列表）

```text
你的最终任务目标是: """{task}"""
可选的Agent列表:{agentData}
当最终任务目标完成后，使用done操作来结束规划，否则按照预定逻辑继续执行
```

#### resources/prompt/promptPlanningTaskMerging.txt

- 子任务上下文合并提示词（最终任务 + 上下文 + 子任务）

```text
为了完成一个最终任务，现在需要你执行其子任务，请你结合最终任务内容，恰当的完成子任务
# 上下文 - 这里放置这其他子任务的中间结果，如果对你的子任务有帮助，请信任并使用这些数据
{context}
# 最终任务
{targetTask}
# 子任务
{subTask}
现在，以最终任务和上下文内容为参考，着重关注你的子任务并完成它
注意！在完成子任务后立刻使用done操作结束，无需关注目标任务是否完成
```

#### resources/prompt/promptPlanningStatus.txt

- 规划 Agent 当前状态模板（子任务链、最新结果、步骤与时间）

```text
[任务历史记忆到此结束]
[当前状态信息从此处开始]
下面的信息是一次性的 - 如果你需要记录任何内容请将其保存在memory字段中
# 当前子任务链
{subTaskChain}
# 上个子任务执行结果
{latestResult}
# 步骤信息
{stepData}
# 时间信息
{dateTime}
```

#### /agent/planning/ReActPlanningAgent.java

- 任务规划 Agent（入口），拆解子任务、调度子 Agent 并汇总结果

```java
@Slf4j
public class ReActPlanningAgent extends ReActBaseAgent {

    @Resource
    private PromptManagement promptManagement;
    @Resource(name = ModelConfig.PLAN_AGENT)
    private ChatModel chatModel;
    // 目标任务
    private String targetTask;
    // 子任务中间结果
    private final Map<String, String> subTaskMidResult = new ConcurrentHashMap<>();
    // 存放agent，key：agentName，value：功能描述
    private final Map<String, String> agentInfo = new HashMap<>();
    // 线程安全的动态数组，用来存储子任务链
    private final CopyOnWriteArrayList<SubTaskNode> subTaskChain = new CopyOnWriteArrayList<>();

    public ReActPlanningAgent(MessageSession messageSession) {
        super(messageSession);
    }

    @PostConstruct
    void init() {
        // 将需要的智能体名称和描述添加到智能体信息中
        agentInfo.put(AgentTypeEnum.BROWSER_AGENT.getAgentName(), AgentTypeEnum.BROWSER_AGENT.getDesc());
        agentInfo.put(AgentTypeEnum.TABLE_AGENT.getAgentName(), AgentTypeEnum.TABLE_AGENT.getDesc());
        agentInfo.put(AgentTypeEnum.CHART_AGENT.getAgentName(), AgentTypeEnum.CHART_AGENT.getDesc());
        agentInfo.put(AgentTypeEnum.HTML_DOC_AGENT.getAgentName(), AgentTypeEnum.HTML_DOC_AGENT.getDesc());
        agentInfo.put(AgentTypeEnum.AMAP_AGENT.getAgentName(), AgentTypeEnum.AMAP_AGENT.getDesc());
        agentInfo.put(AgentTypeEnum.MARKDOWN_AGENT.getAgentName(), AgentTypeEnum.MARKDOWN_AGENT.getDesc());
    }


    @Override
    public String reActSolve(String task) {
        this.subTaskChain.clear();
        this.subTaskMidResult.clear();
        this.targetTask = task;
        return super.reActSolve(task);
    }

    @Override
    protected String getCurrentStatus() {
        // 获取任务链中的最后一个任务，查找到对应的Agent进行执行
        this.subTaskChain.stream()
                .reduce((x, y) -> y)
                .ifPresent(last -> {
                    // 获取当前任务
                    String originalTask = last.getSubTask();
                    // 将原任务与目标任务合并
                    String subTaskWithCtx = this.taskMerging(targetTask, originalTask, subTaskMidResult);

                    // 查找对应的智能体，修改最大步数为当前任务的最大步数
                    Function<MessageSession, Agent> agentFunction = AgentFactory.getAgent(AgentTypeEnum.agentNameOf(last.getAgent()));
                    if (ObjectUtil.isEmpty(agentFunction)) {
                        return;
                    }
                    var agent = agentFunction.apply(super.messageSession);
                    if (agent instanceof ReActBaseAgent base) {
                        // 修改任务的最大步数为最后一个任务的最大步数
                        base.resetReActConfig(c -> c.setMaxStep(last.getMaxStep()));
                    }

                    // 调用智能体，获取结果
                    String result = agent.solveTask(subTaskWithCtx);
                    if (agent instanceof ReActBaseAgent base) {
                        // 设置结果的步数，就是当前的任务的步数
                        last.setResultStep(base.getCurrentStep());
                    }
                    // 将结果保存到中间结果中
                    subTaskMidResult.put(originalTask, result);
                    last.setResult(result);
                });

        // 将子任务链中的结果以字符串拼接，拼接格式为：子任务1->子任务2->子任务3
        var chainStr = subTaskChain.stream()
                .map(SubTaskNode::strInStatus)
                .reduce((x, y) -> x + "->" + y)
                .orElse("[Empty]");

        // 将子任务链中最后一个任务的结果拼接
        var latestStr = subTaskChain.stream()
                .reduce((x, y) -> y)
                .map(SubTaskNode::getResult)
                .orElse("[Empty]");

        // 将结果拼接到模板中，作为下次调用大模型的历史对话
        var params = Map.of(
                "stepData", StrUtil.format("{}/{}", super.currentStep, super.reActConfig.getMaxStep()),
                "dateTime", DateUtil.now(),
                "subTaskChain", chainStr,
                "latestResult", latestStr);
        return StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.PLANNING_STATUS), params);
    }

    private String taskMerging(String targetTask, String subTask, Object context) {
        String prompt = this.promptManagement.getPrompt(Constant.Prompts.PLANNING_TASK_MERGING);
        var params = Map.of(
                "targetTask", targetTask,
                "subTask", subTask,
                "context", Convert.toStr(context));
        return StrUtil.format(prompt, params);
    }

    @Override
    protected boolean isStatusSignificantChanged() {
        // 计划Agent每次的action只需要执行一个，后面的action不再执行
        return true;
    }

    @Override
    protected void addInitInput(List<Message> inputList, String task) {
        // 添加系统消息
        inputList.add(SystemMessage.builder()
                .text(promptManagement.getPrompt(Constant.Prompts.PLANNING_SYSTEM))
                .build());

        // 添加用户消息
        inputList.add(UserMessage.builder()
                .text(this.getPromptPlanningUserTask(task))
                .build());

        // 添加说明
        inputList.add(UserMessage.builder()
                .text("[你的历史记忆从此处开始]")
                .build());
    }

    private String getPromptPlanningUserTask(String task) {
        var promptPlanningSystem = this.promptManagement.getPrompt(Constant.Prompts.PLANNING_USER_TASK);
        var param = Map.of(
                Constant.TASK, task,
                Constant.AGENT_DATA, String.valueOf(agentInfo));
        return StrUtil.format(promptPlanningSystem, param);
    }

    @Tool(description = "规划下一个子任务节点")
    public String generateNext(@ToolParam(description = "agent名称") String agent,
                               @ToolParam(description = "子任务内容") String subTask,
                               @ToolParam(description = "完成任务的最大步数") int maxStep) {
        var res = subTaskChain.stream()
                .reduce((x, y) -> y) // 获取最后一个元素
                .map(p -> { // 对最后一个任务进行描述，生成了新的子任务
                    var result = "子任务{}的执行结果:\n{}\n基于此结果成功规划下一个子任务节点:{}";
                    return StrUtil.format(result, p.getSubTask(), p.getResult(), subTask);
                })
                // 没有子任务，就生成新的任务
                .orElseGet(() -> StrUtil.format("成功规划下一个子任务节点:{}", subTask));

        // 生成新的子任务节点
        SubTaskNode subTaskNode = SubTaskNode.builder()
                .agent(agent)
                .subTask(subTask)
                .maxStep(maxStep)
                .build();
        // 将子任务加入到任务链中
        this.subTaskChain.add(subTaskNode);
        return res;
    }

    @Override
    protected List<ToolCallbackProvider> toolCallbackProvider() {
        // 将当前对象中标记为@Tool解析出来，作为工具回调
        return List.of(() -> ToolCallbacks.from(ReActPlanningAgent.this));
    }


    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class SubTaskNode {
        private String agent;
        private String subTask;
        private int maxStep;
        private String result;
        private int resultStep = -1;

        public String strInStatus() {
            return StrUtil.format("[{},Task:{},Result:{},resultStep:{}]",
                    agent,
                    subTask,
                    StrUtil.truncateUtf8(result, 20),
                    resultStep);
        }
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### /agent/AgentFactory.java

- Agent 注册与工厂，按 AgentTypeEnum 创建（原型作用域）Agent 实例

```java
@Configuration
public class AgentFactory {

    public static final Map<AgentTypeEnum, Function<MessageSession, Agent>> AGENT_FUNC_MAP = new HashMap<>();

    /**
     * 初始化方法，完成Agent的注册
     */
    @PostConstruct
    public void init() {
        // 注册任务规划智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.RE_ACT_PLANNING_AGENT, this::reActPlanningAgent);
        // 注册浏览器智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.BROWSER_AGENT, this::reActBrowserAgent);
        // 注册表格智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.TABLE_AGENT, this::tableAgent);
        // 注册图表智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.CHART_AGENT, this::chartAgent);
        // 注册网页文档智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.HTML_DOC_AGENT, this::htmlDocAgent);
        // 注册高德地图智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.AMAP_AGENT, this::amapAgent);
        // 注册Markdown智能体
        AGENT_FUNC_MAP.put(AgentTypeEnum.MARKDOWN_AGENT, this::markdownAgent);
    }

    /**
     * 根据agentTypeEnum获取对应的Agent
     */
    public static Function<MessageSession, Agent> getAgent(AgentTypeEnum agentTypeEnum) {
        Function<MessageSession, Agent> fun = AGENT_FUNC_MAP.get(agentTypeEnum);
        if (null == fun) {
            throw new IllegalArgumentException("找不到对应的智能体: " + agentTypeEnum);
        }
        return fun;
    }

    /**
     * 任务规划智能体，交由Spring管理
     *
     * @param messageSession 会话对象
     * @return 查找到的智能体实例
     */
    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
//    @SuppressWarnings("SpringJavaInjectionPointsAutowiringInspection")//抑制参数检查
    public Agent reActPlanningAgent(MessageSession messageSession) {
        return new ReActPlanningAgent(messageSession);
    }


    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent reActBrowserAgent(MessageSession messageSession) {
        return new ReActBrowserAgent(messageSession);
    }

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent tableAgent(MessageSession messageSession) {
        return new TableAgent(messageSession);
    }

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent chartAgent(MessageSession messageSession) {
        return new ChartAgent(messageSession);
    }

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent htmlDocAgent(MessageSession messageSession) {
        return new HtmlDocAgent(messageSession);
    }

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent amapAgent(MessageSession messageSession) {
        return new AMAPAgent(messageSession);
    }

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public Agent markdownAgent(MessageSession messageSession) {
        return new MarkdownAgent(messageSession);
    }
}
```

#### /playwright/PlaywrightComponentFactory.java

- 创建 PageSession 原型 Bean（浏览器页面会话）

```java
@Slf4j
@Configuration
public class PlaywrightComponentFactory {

    @Bean
    @Scope(value = ConfigurableBeanFactory.SCOPE_PROTOTYPE)
    public PageSession pageSession(BrowserContext ctx) {
        return new PageSession(ctx);
    }
}
```

#### /playwright/PlaywrightManagement.java

- 管理 Playwright 生命周期，提供 Chromium 持久化上下文操作

```java
/**
 * 封装了 Playwright 管理
 */
@Getter
@Component
public class PlaywrightManagement {

    // Playwright 实例，用于创建和管理浏览器
    private Playwright playwright;

//    @Value("${file.base:/tmp/playwrightContext}")
//    private String fileBase;
    //建议以下写法
    @Value("${file.base}/tmp/playwrightContext")
    private String fileBase;

    public <T> T browserContextOperation(Function<BrowserContext, T> func) {
        // 默认使用路径 /tmp/playwrightContext 和非无头模式启动 Chromium
        LaunchPersistentContextOptions op = new LaunchPersistentContextOptions();
        op.setHeadless(false);
        Path path = new File(this.fileBase).toPath();

        // 封装了 try-with-resources 模式自动关闭浏览器资源
        try (var ctx = this.playwright.chromium().launchPersistentContext(path, op)) {
            return func.apply(ctx);
        }


    }

    /**
     * 在 Bean 初始化时创建 Playwright 实例
     */
    @PostConstruct
    void init() {
        this.playwright = Playwright.create();
    }

    /**
     * 在 Bean 销毁前关闭 Playwright，释放资源
     */
    @PreDestroy
    void destroy() {
        this.playwright.close();
    }
}
```

- tips：`file.base` 建议以 `/` 结尾，再拼接 `/tmp/playwrightContext`

![IDEA 提示：@Value("${file.base}/tmp/playwrightContext") 的写法更稳妥](/images/my-manus/tips-playwright.png)

#### resources/prompt/promptPageStatus.txt

- 浏览器 Agent 页面状态模板（URL、tab 列表、可交互元素树、滚动信息等）

```text
[任务历史记忆到此结束]
[当前状态信息从此处开始]
下面的信息是一次性的 - 如果你需要记录任何内容请将其保存在memory字段中
# 当前浏览器tab地址
{url}
# 当前浏览器全部tab信息
{pageListInfo}
# 含有可交互元素的页面信息
{pageData}
{scrollData}
# 步骤信息
{stepData}
# 时间信息
{dateTime}
```

- 页面封装 + 页面标注：提取**有效的元素**内容，每一个标注的元素都包含 data-testid 属性

#### /agent/browser/PageSession.java

- 浏览器页面会话封装，负责元素标注、页面状态采集与 goToUrl/clickElement/extractContent 等浏览器动作

```java
/**
 * 对于 Playwright 的页面会话，用于管理页面的导航、动作和元素分析等操作。
 */
@Slf4j
public class PageSession {

    private static final String PLAYWRIGHT_CONTAINER_REMOVE = "document.getElementById(\"playwright-highlight-container\")?.remove()";
    private static final String PLAYWRIGHT_DATATESTID_REMOVE = """
            document.querySelectorAll('*').forEach(element => {
                    if (element.hasAttribute('data-testid')) {
                      element.removeAttribute('data-testid');
                    }
                  });
            """;
    public static final String AMOUNT = "amount";
    private static final String HIGHLIGHT_INDEX = "highlightIndex";
    // 等待超时时间，单位为毫秒
    private static final long WAIT_TIMEOUT = 5000L;

    @Resource
    private PromptManagement promptManagement;
    @Resource
    private PageContentExtractService pageContentExtractService;
    private final Map<Integer, JSONObject> allElement = new TreeMap<>();
    private Integer rootId;
    private final String buildDomJS;
    private final Set<String> attributeKey;
    private final BrowserContext browserContext;
    private final List<Page> openInOperation = new LinkedList<>();
    @Setter
    @Getter
    private int pageIndex;
    @Getter
    private String pageListInfo;
    private int flagNavi = 0;
    private int flagNewPage = 0;
    private int flagTabChanged = 0;
    private String originalContent;

    public PageSession(BrowserContext browserContext) {
        this.browserContext = browserContext;
        this.pageIndex = 0;
        this.attributeKey = Set.of("title", "type", "name", "role", "tabindex", "aria-label", "placeholder", "value", "alt", "aria-expanded", "class");
        this.buildDomJS = ResourceUtil.readUtf8Str("js/buildDomTree.js");
    }

    /**
     * 清除页面状态标志
     */
    public void clearFlag() {
        this.flagNavi = 0;
        this.flagNewPage = 0;
        this.flagTabChanged = 0;
    }

    /**
     * 刷新页面信息，包括当前页面的标题、URL
     */
    private void refreshPageInfo() {
        var pageListInfo = new StringBuilder();
        var page = listPageWithoutExtension();
        var pageArr = page.toArray(Page[]::new);
        var lst = Stream.iterate(0, i -> i + 1).limit(pageArr.length)
                .map(i -> new BrowserTabInfo(i, pageArr[i].title(), pageArr[i].url()))
                .toList();
        pageListInfo.append(JSONUtil.toJsonStr(lst)).append("\n");
        pageListInfo.append("current at index:").append(this.pageIndex).append("\n");
        pageListInfo.append("using 'switchTab' action to change browser tab\n");
        this.pageListInfo = pageListInfo.toString();
        this.originalContent = currentPage().content();
    }

    /**
     * 是否发生异常情况
     */
    public boolean isStatusSignificantChanged() {
        if (flagNavi != 0 || flagNewPage != 0 || flagTabChanged != 0) {
            return true;
        }
        try {
            var page = currentPage();
            var opt = new WaitForSelectorOptions();
            opt.setTimeout(WAIT_TIMEOUT);

            var handle = page.waitForSelector("#playwright-highlight-container", opt);
            return handle == null;
        } catch (Exception e) {
            log.trace("significantChanged by exception", e);
            return true;
        }
    }

    private void reAnalyze() {
        this.refreshPageInfo();
        this.removeAnalyzeContainer();
        var page = currentPage();

        var result = page.evaluate(buildDomJS);
        var jo = JSONUtil.parseObj(result);
        var map = jo.getJSONObject("map");
        // 根节点id
        this.rootId = jo.getInt("rootId");
        // 将所有的节点信息写入到allElement中
        map.forEach((k, v) -> allElement.put(Convert.toInt(k), (JSONObject) v));
    }

    /**
     * 等待新页面的出现，超时时间为 3 秒。
     */
    private Optional<Page> waitForNewPage() {
        // waiting for new page
        try {
            var opt = new WaitForPageOptions();
            opt.setTimeout(WAIT_TIMEOUT);
            var newPage = this.browserContext.waitForPage(opt, () -> {});
            this.waitPageIdle(newPage);
            this.flagNewPage = 1;
            return Optional.of(newPage);
        } catch (TimeoutError e) {
            log.trace("no page found after waiting 5 s");
            return Optional.empty();
        }
    }

    /**
     * 等待页面加载完成，超时时间为 5 秒
     */
    private void waitPageIdle(Page p) {
        try {
            p.waitForLoadState();
            var opt = new WaitForLoadStateOptions();
            opt.setTimeout(WAIT_TIMEOUT);
            p.waitForLoadState(LoadState.NETWORKIDLE, opt);
        } catch (TimeoutError e) {
            log.trace("ignore waiting loadstatus timeout.", e);
        }
    }

    /**
     * 获取当前页面对象
     */
    private Page currentPage() {
        return this.listPageWithoutExtension().get(pageIndex);
    }

    /**
     * 列出所有非扩展页面
     */
    private List<Page> listPageWithoutExtension() {
        return browserContext.pages().stream()
                .filter(p -> !p.url().toLowerCase().startsWith("chrome-extension"))
                .toList();
    }

    /**
     * 移除页面中的分析容器
     */
    public void removeAnalyzeContainer() {
        var page = this.listPageWithoutExtension();
        page.forEach(p -> {
            p.evaluate(PLAYWRIGHT_CONTAINER_REMOVE);
            p.evaluate(PLAYWRIGHT_DATATESTID_REMOVE);
        });
    }

    /**
     * 清理页面资源，关闭打开的页面
     */
    public void cleanUp() {
        this.removeAnalyzeContainer();
        this.openInOperation.forEach(Page::close);
    }



    /**
     * 等待页面导航完成
     */
    private boolean waitNavi(Page page, String oldUrl) {
        try {
            var waitForURLOptions = new WaitForURLOptions();
            waitForURLOptions.setTimeout(WAIT_TIMEOUT);
            Predicate<String> urlChanged = s -> !s.equalsIgnoreCase(oldUrl);
            page.waitForURL(urlChanged, waitForURLOptions);
            this.flagNavi = 1;
            return true;
        } catch (TimeoutError e) {
            log.trace("ignore waiting loadstatus timeout.", e);
            return false;
        }
    }

    /**
     * 定位到指定页面，并更新页面索引
     */
    private void locateOn(Page page) {
        this.pageIndex = listPageWithoutExtension().indexOf(page);
        this.openInOperation.add(page);
    }



    /**
     * 向上滚动页面
     */
    public String scrollUp(Map<String, Object> arg) {
        var page = currentPage();
        int amount = Convert.toInt(arg.get(AMOUNT));
        page.evaluate(String.format("window.scrollBy(0, -%s);", amount));
        return "SUCCESS";
    }

    /**
     * 向下滚动页面
     */
    public String scrollDown(Map<String, Object> arg) {
        var page = currentPage();
        int amount = Convert.toInt(arg.get(AMOUNT));
        page.evaluate(String.format("window.scrollBy(0, %s);", amount));
        return "SUCCESS";
    }


    /**
     * 获取当前页面的状态信息，包括 URL、页面数据、滚动信息等
     */
    public String getCurrentPageStatus(int currentStep, int maxStep) {
        this.reAnalyze();
        var page = this.currentPage();
        var params = new HashMap<>();
        params.put("url", page.url());
        params.put("pageListInfo", getPageListInfo());
        var pageData = fromAllElementByTree(rootId);
        params.put("pageData", pageData);
        params.put("stepData", String.format("%s/%s", currentStep, maxStep));
        params.put("dateTime", String.valueOf(new Date()));

        var sc = this.getScrollInfo();
        params.put("scrollData",
                String.format(
                        "...%s pixels above,%s pixels below,using extract_content action to see more information...",
                        sc.getPixelsAbove(), sc.getPixelsBelow()));

        return StrUtil.format(promptManagement.getPrompt(Constant.Prompts.PAGE_STATUS), params);
    }

    private boolean containsHighlighted(Integer indexId) {
        var node = this.allElement.get(indexId);
        if (node.containsKey(HIGHLIGHT_INDEX)) {
            return true;
        }
        return childIdxList(node).stream().anyMatch(this::containsHighlighted);
    }

    private List<Integer> childIdxList(JSONObject node) {
        return Optional.of(node)
                .filter(j -> j.containsKey("children"))
                .map(j -> j.getJSONArray("children")
                        .stream()
                        .map(Convert::toInt)
                        .toList())
                .orElse(Collections.emptyList());
    }

    /**
     * 递归生成页面元素树的字符串
     */
    private String fromAllElementByTree(Integer indexId) {
        var node = this.allElement.get(indexId);
        var childList = this.childIdxList(node);
        var childContent = childList.stream()
                .map(this::fromAllElementByTree)
                .filter(StrUtil::isNotBlank)
                .reduce((x, y) -> x + "\n" + y)
                .orElse(StrUtil.EMPTY);
        if (!node.getBool("isVisible", false)) {
            return childContent;
        }
        if ("TEXT_NODE".equals(node.getStr("type"))) {
            return node.getStr("text") + "\n" + childContent;
        }
        if (node.containsKey(HIGHLIGHT_INDEX)) {
            var highlightIndex = node.getStr(HIGHLIGHT_INDEX);
            var tag = Optional.ofNullable(node.getStr("tagName")).orElse("?");
            var attr = Optional.ofNullable(node.getJSONObject("attributes")).map(this::collectAttribute)
                    .filter(s -> !s.equals(childContent)).orElse(StrUtil.EMPTY);
            var childHighLighted = childList.stream().anyMatch(this::containsHighlighted);
            return childHighLighted ? childContent : String.format("[%s]<%s %s;%s/>", highlightIndex, tag, attr, StrUtil.removeAllSuffix(childContent, "\n"));
        }
        return childContent;
    }

    /**
     * 收集节点的属性信息
     */
    private String collectAttribute(JSONObject node) {
        return node.entrySet().stream()
                .filter(e -> attributeKey.contains(e.getKey()))
                .map(Entry::getValue)
                .map(String::valueOf)
                .reduce((x, y) -> x + ";" + y)
                .orElse(StrUtil.EMPTY);
    }

    public ScrollInfo getScrollInfo() {
        var page = currentPage();
        var scrollY = Convert.toInt(page.evaluate("window.scrollY"));
        var viewportHeight = Convert.toInt(page.evaluate("window.innerHeight"));
        var totalHeight = Convert.toInt(page.evaluate("document.documentElement.scrollHeight"));
        return ScrollInfo.builder()
                .pixelsAbove(scrollY)
                .pixelsBelow(totalHeight - (scrollY + viewportHeight))
                .build();
    }

    @Tool(description = "根据目标，提取相关的内容数据")
    public String extractContent(@ToolParam(description = "要提取的内容描述") String goal) {
        return this.pageContentExtractService.extractContent(originalContent, this.fromAllElementByTree(rootId), goal);
    }

    @Tool(description = "切换到指定的页面标签页")
    public String switchTab(@ToolParam(description = "页面id") int pageId) {
        this.pageIndex = pageId;
        this.reAnalyze();
        this.flagTabChanged = 1;
        return "Action Result:page index change to " + pageId;
    }

    /**
     * 点击指定索引的元素，并处理可能的新页面打开或导航
     */
    @Tool(description = "点击指定索引的元素")
    public String clickElement(@ToolParam(description = "下标") int index) {
        Page page = currentPage();
        String oldUrl = page.url();
        String testId = String.format("zp-%s", index);
        page.getByTestId(testId).click();
        String postfix = waitForNewPage().map(p -> {
            locateOn(p);
            return "new page found after click action:" + p.title();
        }).orElseGet(() -> {
            if (waitNavi(page, oldUrl)) {
                return "navigated to:" + page.title();
            }
            return StrUtil.EMPTY;
        });
        return "Action result: Element clicked!" + postfix;
    }

    /**
     * 导航到指定 URL
     */
    @Tool(description = "导航到指定的url")
    public String goToUrl(@ToolParam(description = "url地址") String url) {
        Page page = currentPage();
        // 复用初始化时新开的空白页，避免额外多开一个空白标签页
        if (!"about:blank".equalsIgnoreCase(page.url())) {
            page = browserContext.newPage();
        }
        page.navigate(url);
        waitNavi(page, StrUtil.EMPTY);
        locateOn(page);
        return "Action result: Navigated to " + url;
    }

    /**
     * 在指定索引的输入框中输入文本
     */
    @Tool(description = "输入框中输入文本")
    public String inputText(@ToolParam(description = "下标") int index,@ToolParam(description = "文本内容") String text) {
        Page page = currentPage();
        String testId = String.format("zp-%s", index);
        var locator = page.getByTestId(testId);
        locator.clear();
        locator.fill(text);
        return "Action result: input text success";
    }

    @Tool(description = "等待指定时间")
    public String wait(@ToolParam(description = "等待时间(秒)") int seconds) {
        try {
            Thread.sleep(seconds * 1_000L);
            return "Action result: you have wait " + seconds + " second(s)";
        } catch (InterruptedException e) {
            return "Action result: InterruptedException(" + e.getMessage() + ")";
        }
    }

    /**
     * 用于存储页面滚动信息
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class ScrollInfo {
        private int pixelsAbove;
        private int pixelsBelow;
    }

    /**
     * 用于存储浏览器标签页的信息
     */
    @Data
    @Builder
    @NoArgsConstructor
    @AllArgsConstructor
    public static class BrowserTabInfo {
        private int index;
        private String title;
        private String url;
    }
}
```

#### resources/prompt/promptExtraPageContent.txt

- 页面内容提取提示词（按提取目标从页面中抽取数据）

```text
您的任务是从指定页面中提取目标相关内容。您将获得一个网页内容和提取目标，需要根据目标从页面中提取所有相关信息。若目标描述模糊，则对页面进行总结。
请严格遵循以下规则执行任务：
 - 若提取目标中包含格式要求，请严格按指定格式输出
 - 输入的页面内容可能丢失原有HTML结构，呈现为线性文本序列。若发现多个疑似相关但无法确定归属的数据片段，需对所有可能相关的内容进行标注说明
 - 尽可能提供详细完整的信息，不得省略任何数据细节
 - 若无目标所需信息但存在相关线索时，返回"未找到所需数据"，并给出完成该任务的建议
 - 完全无相关信息时，请忽略格式要求直接返回"未找到相关数据"
 - 所有输出信息需保持原始数据的完整性，不得进行概括或简化
提取目标：{goal}
页面内容：{page}
```

大模型页面标注的有效内容提取：

#### /service/PageContentExtractService.java

- 页面内容提取服务接口

```java
/**
 * 提取页面内容服务
 */
public interface PageContentExtractService {

    /**
     * 提取页面中的内容
     *
     * @param originalContent 原始内容（包含所有内容，冗余信息较多，容易超token限制）
     * @param pageInStatus    当前页面的状态（可见的基础标签及文本）
     * @param goal            提取的目标内容
     * @return 提取到的内容
     */
    String extractContent(String originalContent, String pageInStatus, String goal);
}
```

#### /service/impl/PageContentExtractServiceImpl.java

- 按 token 上限选择页面内容形式，再调用大模型按目标提取内容

```java
@Slf4j
@Service
public class PageContentExtractServiceImpl implements PageContentExtractService {

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;

    /**
     * 设置最大的token数量，默认为：64k
     */
//    @Value("${extraction.max-token:64000}")
    @Value("${max-token}")
    private int maxToken;

    @Override
    public String extractContent(String originalContent, String pageInStatus, String goal) {
        var result = new StringBuilder();
        result.append("下面的数据包括文本提取结果，你需要结合两部分数据进行综合考量\n");
        result.append("文本提取结果如下:\n");

        // token数量评估
        var tokenCountEstimator = new JTokkitTokenCountEstimator();
        var doc = Jsoup.parse(originalContent);
        var markDown = FlexmarkHtmlConverter.builder().build().convert(originalContent);
        // 优先级顺序
        // 1.原始html（包含所有内容，冗余信息较多，容易超token限制）
        // 2.markdown保留连接、图片地址等信息、
        // 3.text纯文本内容
        // 4.可见的基础标签及文本（同pageStatus)
        var op = Stream.of(doc.body().html(), markDown, doc.body().text(), pageInStatus)
                .filter(s -> tokenCountEstimator.estimate(s) < maxToken)
                .findFirst();
        if (op.isPresent()) {
            var targetContent = op.get();
            var textBased = this.textExtraction(goal, targetContent);
            result.append(textBased);
        } else {
            result.append("文本Token数量超过最大值，放弃文本分析\n");
        }

        return result.toString();
    }

    public String textExtraction(String goal, String targetContent) {
        var params = Map.of(
                "page", targetContent,
                "goal", Optional.ofNullable(goal).orElse(StrUtil.EMPTY));
        String message = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.EXTRA_PAGE_CONTENT), params);
        return this.chatModel.call(message);
    }
}
```

#### resources/prompt/promptBrowserSystem.txt

- 浏览器 Agent 系统提示词（动作限制、元素交互与内容提取规则）

```text
你是一个用于自动化浏览器任务的AI代理。你遵循‘思考-行动-观察’循环来完成任务，在完成任务的过程中请遵循如下规则:
# 输入格式
[任务]
[先前步骤]
[当前URL]
[打开的标签页]
[交互元素]格式为:[索引]<类型>文本</类型>
 - 索引：交互元素的数字标识符，每次对页面的分析都会导致索引变化，因此你不能依赖历史对话中的索引
 - 类型：HTML元素类型（按钮、输入框等）
 - 文本：元素描述
交互元素示例：
[33]<button>提交表单</button>
 - 只有带[]数字索引的元素可交互
 - 无[]的元素仅提供上下文
# 响应规则
1.响应格式：你必须使用预定义的AgentOutput工具返回具体内容：
{
    "current_state": {
       "evaluation_previous_goal": "这里需要总结上一步结果",
       "memory": "你的记忆：记录已执行操作和需记忆内容",
       "thinking": "你的思考过程：尽量详细的针对行动清单中的每个执行动作，填充导致该操作的输入数据来源并简要说明"
    },
    "action":[{"动作名称": {参数}}, ...] // 按顺序执行
}

evaluation_previous_goal字段：
 - 使用固定格式："上一步中的思路为:<参考上一步的thinking字段>;为此我在上一步的行动是:<参考上一步的action字段>;基于XX结果我判断上一步执行失败|成功了"
 - 初始状态时使用固定值"未知"

memory字段：
 - 记录任务中哪些步骤执行完毕，哪些步骤尚待执行
 - 记录任务的整体执行次数以及其他任何需要记录次数的场景（必须包含具体计数，例如：0/10网站已分析，还有XX待分析等等尽量详细）
 - 若evaluation_previous_goal的结果为失败，你必须在此处记录失败的次数，当连续失败超过一定值时，变更你的action

thinking字段：
 - 此处很重要！你需要在thinking字段中模拟人类思考的行为，例如：我觉得应该XXX、YYY执行成功了，我又完成了一步等，着重说明你为何要执行下面的action，需要包含符合逻辑的详细解释

action字段：
 - 虽然声明成了list，但某些动作仅能独立执行，请参考下面的动作限制部分内容

注意，上述字段的值尽量使用中文进行输出

2.动作限制：
 - 某些动作可以批量执行，但单次最多使用{max_actions}个动作，例如：表单填写：[{"inputText": {"index": 1, "text": "username"}}, {"inputText": {"index": 2, "text": "password"}}, {"clickElement": {"index": 3}}]
 - 某些动作会引起页面显著变化，故仅能独立执行，例如导航goToUrl、切换tab页面switchTab，此时action里仅能有此为一的动作，需要单独运行后结合最新页面状态判断下一步操作
 - 动作列表中的动作将按顺序执行，若页面在某个动作后引起了显著变化，则会立刻中断动作列表的执行，后续的动作都将被忽略
 - 确保动作的高效性（如填写表单可以依次返回多个动作将表单填写完整）
 - 不要假设动作必然成功，即使其返回了"成功"字样，你需要依据当前页面信息做判断

3.元素交互：
 - 只能使用带数字索引的元素

4.导航与错误处理：
 - 无可用元素时尝试其他方法（如打开新标签页）
 - 如果遇到要求登录的页面，请使用wait动作来等待人工登录，长时间无人工操作时尝试其他方法完成任务
 - 请关注你的thinking与memory构成的思维链，如果多次陷入循环，请尝试用其他方法

5.任务的完成：
 - 注意！这里非常关键：当任务完成后，必须通过"done"动作来结束，在done操作的text参数中需要完整的保留所有数据，不能做任何摘要或省略任何数据
 - 未完成最终任务前禁止使用"done"动作
 - 涉及到计数的任务（做xx次、对每一个数据操作等）必须在"memory"中精确计数（例如：已完成3/10次）
 - 任务将在达到最大步骤数时强制结束，此时你需要在任务未能完成的前提下作出必要总结，以及汇总截至到目前步骤的全部数据

6.内容提取：
 - extractContent提取内容仅限当前HTML页面（PDF/XLS等格式禁用extractContent）
 - extractPDFContent专用于提取指定的pdf文件内容
```

#### resources/prompt/promptBrowserUserTask.txt

- 浏览器 Agent 用户任务提示词

```text
使用中国境内的网站完成以下任务：{task}
```

#### /agent/browser/ReActBrowserAgent.java

- 浏览器 Agent（ReAct），在 Playwright 上下文中完成网页操作（首次需通过百度安全认证）

```java
@Slf4j
public class ReActBrowserAgent extends ReActBaseAgent {

    @Resource
    private PromptManagement promptManagement;
    @Resource
    private PlaywrightManagement playwrightManagement;
    @Resource
    private PlaywrightComponentFactory playwrightComponentFactory;

    private PageSession pageSession;

    public ReActBrowserAgent(MessageSession messageSession) {
        super(messageSession);
    }

    @Override
    public String reActSolve(String task) {
        return this.playwrightManagement
                .browserContextOperation(browserContext -> this.runWithContext(task, browserContext));
    }

    private String runWithContext(String task, BrowserContext ctx) {
        try {
            this.pageSession = this.playwrightComponentFactory.pageSession(ctx);
            var result = super.reActSolve(task);
            this.pageSession.cleanUp();
            return result;
        } catch (Exception e) {
            log.error("ReActBrowserAgent runWithContext error", e);
            return ExceptionUtil.getMessage(e);
        }
    }

    @Override
    protected List<ToolCallbackProvider> toolCallbackProvider() {
        return List.of(() -> ToolCallbacks.from(this.pageSession));
    }

    @Override
    protected String getCurrentStatus() {
        try {
            // 清空页面标志
            this.pageSession.clearFlag();
            // 获取当前页面状态
            return this.pageSession.getCurrentPageStatus(currentStep, super.reActConfig.getMaxStep());
        } catch (Exception e) {
            return "Exception in getCurrent page status:" + ExceptionUtil.getMessage(e);
        }
    }

    @Override
    protected void addInitInput(List<Message> inputList, String task) {
        // 添加系统消息
        inputList.add(SystemMessage.builder()
                .text(this.getPrompt(Constant.Prompts.BROWSER_SYSTEM, Map.of(Constant.MAX_ACTIONS, super.reActConfig.getMaxActionPerCall())))
                .build());

        // 添加用户消息
        inputList.add(UserMessage.builder()
                .text(this.getPrompt(Constant.Prompts.BROWSER_USER_TASK, Map.of(Constant.TASK, task)))
                .build());

        // 添加一个用户示例
        inputList.add(new UserMessage("下面是一个例子:"));

        AssistantMessage.ToolCall toolCall = new AssistantMessage.ToolCall(
                "1",
                "function",
                AGENT_OUTPUT_METHOD,
                "{'action': [{'clickElement': {'index': 0}}], 'current_state': {'evaluation_previous_goal': 'Success - 基于页面信息，我判断成功打开了某个页面', 'memory': '现在1/10的任务已完成', 'thinking': '接下来需要点击索引为0的元素'}}");
        inputList.add(new AssistantMessage("", Map.of(), List.of(toolCall)));
        inputList.add(new ToolResponseMessage(List.of(new ToolResponseMessage.ToolResponse("1", AGENT_OUTPUT_METHOD, "SUCCESS"))));
        inputList.add(new UserMessage("[以下是任务历史记录]"));
    }

    private String getPrompt(String name, Map<String, Object> params) {
        String prompt = this.promptManagement.getPrompt(name);
        return StrUtil.format(prompt, params);
    }

    @Override
    protected boolean isStatusSignificantChanged() {
        return this.pageSession.isStatusSignificantChanged();
    }
}
```

### 五、在线预览 + 文件存储

#### /controller/ContentController.java

- 文件下载与在线预览接口

```java
/**
 * 内容控制器，用于处理与文件内容相关的请求，如下载和预览。
 */
@RestController
@RequiredArgsConstructor
public class ContentController {

    /**
     * 文件存储服务，提供文件的存储和检索功能。
     */
    private final FileStorageService fileStorageService;

    /**
     * 下载文件接口。
     *
     * @param uuid 文件唯一标识符。
     * @param name 下载时使用的文件名。
     * @return 包含 InputStreamResource 的 ResponseEntity 对象，表示可下载的文件资源。
     */
    @GetMapping(FileStorageService.DOWNLOAD_PATH)
    public ResponseEntity<InputStreamResource> download(@PathVariable("uuid") String uuid, @RequestParam("name") String name) {
        var dw = this.fileStorageService.generateDownloadableContent(uuid);
        return ResponseEntity.ok()
                .contentType(dw.type())
                .header("Content-disposition", "attachment; filename=" + name)
                .body(new InputStreamResource(dw.src()));
    }

    /**
     * 预览文件接口。
     *
     * @param uuid 文件唯一标识符。
     * @return 包含 InputStreamResource 的 ResponseEntity 对象，表示可预览的文件资源。
     */
    @GetMapping(FileStorageService.OPEN_PATH)
    public ResponseEntity<InputStreamResource> open(@PathVariable("uuid") String uuid) {
        var dw = this.fileStorageService.generateDownloadableContent(uuid);
        return ResponseEntity.ok()
                .contentType(dw.type())
                .body(new InputStreamResource(dw.src()));
    }
}
```

#### /service/FileStorageService.java

- 文件存储服务接口（保存、生成下载/预览链接、读取文件流）

```java
/**
 * 文件存储服务接口，提供文件存储、下载链接生成及文件内容获取等功能。
 */
public interface FileStorageService {

    /**
     * 下载路径模板，用于构建基于 UUID 的文件下载 URL。
     */
    String DOWNLOAD_PATH = "/content/download/{uuid}";

    /**
     * 预览路径模板，用于构建基于 UUID 的文件在线打开 URL。
     */
    String OPEN_PATH = "/content/open/{uuid}";

    /**
     * 保存文件数据，并返回对应的唯一标识符（UUID）。
     *
     * @param data 文件字节数据
     * @return 文件的唯一标识符（UUID）
     */
    String saveFile(byte[] data);

    /**
     * 生成文件下载链接。
     *
     * @param name 文件原始名称
     * @param uuid 文件唯一标识符
     * @return 下载链接字符串
     */
    String generateDownloadUrl(String name, String uuid);

    /**
     * 生成文件预览或打开链接。
     *
     * @param uuid 文件唯一标识符
     * @return 预览链接字符串
     */
    String generateOpenUrl(String uuid);

    /**
     * 根据文件 UUID 获取可下载的内容对象，包含媒体类型和输入流。
     *
     * @param uuid 文件唯一标识符
     * @return 可下载内容对象，包含媒体类型和输入流
     */
    DownloadTableContent generateDownloadableContent(String uuid);

    /**
     * 可下载内容的数据结构，包含媒体类型和输入流。
     *
     * @param type 媒体类型（如 application/pdf、image/jpeg）
     * @param src  输入流，用于读取文件内容
     */
    record DownloadTableContent(MediaType type, InputStream src) {
    }
}
```

#### /service/impl/FileStorageServiceImpl.java

- 以 UUID 落盘存储文件，基于 Tika 识别文件类型并提供下载/预览

```java
@Slf4j
@Service
public class FileStorageServiceImpl implements FileStorageService {

    private final Tika tika = new Tika();
    @Value("${file.base:/tmp/}")
    private String baseFolder;
    @Value("${file.domain:http://localhost:18081}")
    private String domain;

    @Override
    public String saveFile(byte[] data) {
        var uuid = IdUtil.fastSimpleUUID();
        FileUtil.writeBytes(data, this.getFilePath(uuid));
        return uuid;
    }

    private String getFilePath(String uuid) {
        return baseFolder + uuid;
    }

    @Override
    public String generateDownloadUrl(String name, String uuid) {
        return StrUtil.format("{}{}?name={}",
                domain,
                StrUtil.format(DOWNLOAD_PATH, Map.of("uuid", uuid)),
                name);
    }

    @Override
    public String generateOpenUrl(String uuid) {
        return StrUtil.format("{}{}",
                domain,
                StrUtil.format(OPEN_PATH, Map.of("uuid", uuid)));
    }

    @Override
    public DownloadTableContent generateDownloadableContent(String uuid) {
        // 获取文件输入流
        var is = FileUtil.getInputStream(this.getFilePath(uuid));
        try {
            // 通过tika获取文件类型
            String mimeType = tika.detect(is);
            // 创建下载内容对象返回
            return new DownloadTableContent(new MediaType(MediaType.valueOf(mimeType), StandardCharsets.UTF_8), is);
        } catch (Exception e) {
            log.error("IOException in generateDownloadableContent", e);
            return new DownloadTableContent(MediaType.APPLICATION_OCTET_STREAM, is);
        }
    }
}
```

### 六、可视化内容生成

> 新增 Agent 时，需要分别在 AgentFactory 和 ReActPlanningAgent 的 init() 中注册。

#### /agent/table/TableAgent.java

- 调用大模型生成表格 HTML，保存文件并向客户端推送下载链接

```java
@Slf4j
public class TableAgent extends BaseAgent {

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;
    @Resource
    private FileStorageService fileStorageService;
    private final MessageSession messageSession;

    public TableAgent(MessageSession messageSession) {
        this.messageSession = messageSession;
    }

    @Override
    protected String solve(String task) {
        //1. 调用大模型生成html内容
        var params = Map.of(Constant.TASK, task);
        var prompt = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.TABLE), params);
        var html = this.chatModel.call(prompt);

        //2. 存储文件，生成下载地址
        var uuid = this.fileStorageService.saveFile(StrUtil.utf8Bytes(html));
        var url = this.fileStorageService.generateDownloadUrl("table.html", uuid);

        //3. 通过session发送信息给客户端
        var ms = DialogMessageDTO.builder()
                .text("[TableAgent]文件生成")
                .fileUrl(url)
                .build();
        this.messageSession.sendMessage(ms);

        //4. 返回内容给大模型
        var openurl = this.fileStorageService.generateOpenUrl(uuid);
        return StrUtil.format("""
                [TableAgent]
                生成可打开的url:{}
                生成的可下载url:{}
                """, openurl, url);
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### resources/prompt/promptTable.txt

- 表格生成提示词

```text
{task},现在你需要生成一个html文件，把提供的数据绘制成恰当的表格，并遵循下列规则
 - 生成包含表格数据的html主体
 - 如果使用到js、css的cdn，请使用中国大陆境内可访问的cdn地址，例如bootCDN
 - 数据中可能存在冗余的部分，某些数据可能缺少部分种类，绘图时请关注所有数据共有的部分
 - 包含一个导出为excel的功能
 - 输出格式要求（必须严格执行）：
 1. 直接输出HTML源码本身，不要用Markdown代码块包裹，响应中不得出现任何三个连续反引号字符，也不得出现任何代码块语言标记（例如紧跟三个反引号的html字样）。
 2. 响应的第一个字符必须是"<"：首行必须精确为 <!DOCTYPE html>，最后一行必须精确为 </html>，</html> 之后不得有任何字符、空行或说明。
 3. 不得输出任何解释性文字、前言或结语（例如"以下是生成的代码"），只输出HTML源码。
 4. 输出前自检：若开头出现了反引号围栏标记，必须先删除再输出，确保响应以 <!DOCTYPE html> 开始。
```

#### /agent/chart/ChartAgent.java

- 调用大模型生成图表 HTML，保存文件并向客户端推送下载链接

```java
@Slf4j
public class ChartAgent extends BaseAgent {

    private final MessageSession messageSession;

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;
    @Resource
    private FileStorageService fileStorageService;

    public ChartAgent(MessageSession messageSession) {
        this.messageSession = messageSession;
    }

    @Override
    protected String solve(String task) {
        // 1.LLM生成 html
        var params = Map.of(Constant.TASK, task);
        var prompt = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.CHART), params);
        var html = this.chatModel.call(prompt);

        // 2.存储文件，生成下载地址
        var uuid = this.fileStorageService.saveFile(StrUtil.utf8Bytes(html));
        var url = this.fileStorageService.generateDownloadUrl("chart.html", uuid);

        // 3.走session返回到message里
        var ms = DialogMessageDTO.builder()
                .text("[ChartAgent]文件生成")
                .fileUrl(url)
                .build();
        this.messageSession.sendMessage(ms);

        return StrUtil.format("""
                [ChartAgent]
                生成可打开的url:{}
                生成的可下载url:{}
                """, this.fileStorageService.generateOpenUrl(uuid), url);
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### resources/prompt/promptChart.txt

- 图表生成提示词

```text
{task},现在你需要生成一个html文件，把提供的数据绘制成恰当的图表，并遵循下列规则
 - 生成html主体，并使用javascript绘制图表
 - 如果使用到js、css的cdn，请使用中国大陆境内可访问的cdn地址，例如bootCDN
 - 数据中可能存在冗余的部分，某些数据可能缺少部分种类，绘图时请关注所有数据共有的部分
 - 注意数据的单位是否一致，如果不一致请尝试转换
 - 输出格式要求（必须严格执行）：
 1. 直接输出HTML源码本身，不要用Markdown代码块包裹，响应中不得出现任何三个连续反引号字符，也不得出现任何代码块语言标记（例如紧跟三个反引号的html字样）。
 2. 响应的第一个字符必须是"<"：首行必须精确为 <!DOCTYPE html>，最后一行必须精确为 </html>，</html> 之后不得有任何字符、空行或说明。
 3. 不得输出任何解释性文字、前言或结语（例如"以下是生成的代码"），只输出HTML源码。
 4. 输出前自检：若开头出现了反引号围栏标记，必须先删除再输出，确保响应以 <!DOCTYPE html> 开始。
```

#### /agent/html/HtmlDocAgent.java

- 调用大模型生成网页（多媒体文档）HTML，保存文件并推送下载链接

```java
@Slf4j
public class HtmlDocAgent extends BaseAgent {

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;
    @Resource
    private FileStorageService fileStorageService;

    private final MessageSession messageSession;

    public HtmlDocAgent(MessageSession messageSession) {
        this.messageSession = messageSession;
    }

    @Override
    protected String solve(String task) {
        // 1.LLM生成 html
        var params = Map.of(Constant.TASK, task);
        var prompt = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.HTML_DOC), params);
        var html = this.chatModel.call(prompt);

        // 2.存储文件，生成下载地址
        var uuid = this.fileStorageService.saveFile(StrUtil.utf8Bytes(html));
        var url = this.fileStorageService.generateDownloadUrl("htmldoc.html", uuid);

        // 3.走session返回到message里
        var ms = DialogMessageDTO.builder()
                .text("[HtmlDocAgent]文件生成")
                .fileUrl(url)
                .build();
        this.messageSession.sendMessage(ms);

        return StrUtil.format("""
                [HtmlDocAgent]
                生成可打开的url:{}
                生成的可下载url:{}
                """, this.fileStorageService.generateOpenUrl(uuid), url);
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### resources/prompt/promptHtmlDoc.txt

- 网页文档生成提示词

```text
{task},现在你需要生成一个html多媒体文档并遵循下列规则
 - 根据要求以及提供的数据返回html主体
 - 如果使用到js、css的cdn，请使用中国大陆境内可访问的cdn地址，例如bootCDN
 - 若信息中包含特定app才能打开的特殊协议链接，请将其转换为二维码
 - 输出格式要求（必须严格执行）：
 1. 直接输出HTML源码本身，不要用Markdown代码块包裹，响应中不得出现任何三个连续反引号字符，也不得出现任何代码块语言标记（例如紧跟三个反引号的html字样）。
 2. 响应的第一个字符必须是"<"：首行必须精确为 <!DOCTYPE html>，最后一行必须精确为 </html>，</html> 之后不得有任何字符、空行或说明。
 3. 不得输出任何解释性文字、前言或结语（例如"以下是生成的代码"），只输出HTML源码。
 4. 输出前自检：若开头出现了反引号围栏标记，必须先删除再输出，确保响应以 <!DOCTYPE html> 开始。
```

#### /agent/markdown/MarkdownAgent.java

- 调用大模型生成 Markdown 文档，保存文件并推送下载链接

```java
@Slf4j
public class MarkdownAgent extends BaseAgent {

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;
    @Resource
    private FileStorageService fileStorageService;
    private final MessageSession messageSession;

    public MarkdownAgent(MessageSession messageSession) {
        this.messageSession = messageSession;
    }

    @Override
    protected String solve(String task) {
        //1. 调用大模型生成html内容
        var params = Map.of(Constant.TASK, task);
        var prompt = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.MARKDOWN), params);
        var html = this.chatModel.call(prompt);

        //2. 存储文件，生成下载地址
        var uuid = this.fileStorageService.saveFile(StrUtil.utf8Bytes(html));
        var url = this.fileStorageService.generateDownloadUrl("markdown.md", uuid);

        //3. 通过session发送信息给客户端
        var ms = DialogMessageDTO.builder()
                .text("[MarkdownAgent]文件生成")
                .fileUrl(url)
                .build();
        this.messageSession.sendMessage(ms);

        //4. 返回内容给大模型
        var openurl = this.fileStorageService.generateOpenUrl(uuid);
        return StrUtil.format("""
                [MarkdownAgent]
                生成可打开的url:{}
                生成的可下载url:{}
                """, openurl, url);
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### resources/prompt/promptMarkdown.txt

- Markdown 文档生成提示词

```text
{task}，现在你需要生成一个规范的Markdown(.md)文件，并遵循下列规则：

- 使用标准Markdown语法（GFM标准）
- 表格数据必须使用Markdown表格语法呈现
- 标题层级要合理（从#到######）
- 包含必要的代码块时需标注语言类型
- 数学公式使用LaTeX格式（$...$或$$...$$）
- 图表使用mermaid语法（需用```mermaid代码块包裹）
- 自动识别并高亮显示关键数据
- 对复杂表格进行必要优化（超过5列的表格建议拆分）
- 禁止使用 ```markdown 来包裹文件内容

注意事项：
1. 不要包含任何HTML标签
2. 不要使用Markdown代码块包裹整体输出
3. 自动优化长表格的可读性（可添加<br>换行）
4. 中文与英文/数字间自动添加空格
5. 标题需带锚点链接（如：## 章节标题 {#anchor}）
```

### 七、地图服务

- 基于 AI 大模型和高德提供的 MCP 服务实现路线规划和地理信息操作。

#### /agent/amap/AMAPAgent.java

- 地图 Agent，按配置选择 MCP 连接方式并调用高德工具完成查询与路线规划

```java
@Slf4j
public class AMAPAgent extends BaseAgent {

    private static final String MODE_STREAMABLE_HTTP = "streamable-http";

    @Resource(name = ModelConfig.MAIN_AGENT)
    private ChatModel chatModel;
    @Resource
    private PromptManagement promptManagement;
    @Resource
    private SseShortConnectionSupport sseShortConnectionSupport;
    @Resource
    private StreamableHttpConnectionSupport streamableHttpConnectionSupport;

    /**
     * mcp连接方式，可选 streamable-http / sse
     */
    @Value("${amap-mcp-mode:streamable-http}")
    private String amapMcpMode;

    private final MessageSession messageSession;

    public AMAPAgent(MessageSession messageSession) {
        this.messageSession = messageSession;
    }

    @Override
    protected String solve(String task) {
        var params = Map.of(Constant.TASK, task);
        var prompt = StrUtil.format(this.promptManagement.getPrompt(Constant.Prompts.AMAP_SYSTEM), params);
        //调用大模型
        ChatOptions opt = OpenAiChatOptions.builder()
                .toolCallbacks(amapToolCallbacks())
                .build();
        Prompt req = new Prompt(prompt, opt);

        var resp = this.chatModel().call(req);
        return Optional.of(resp)
                .map(ChatResponse::getResult)
                .map(Generation::getOutput)
                .map(AssistantMessage::getText)
                .orElseThrow();
    }

    private ToolCallback[] amapToolCallbacks() {
        if (MODE_STREAMABLE_HTTP.equalsIgnoreCase(this.amapMcpMode)) {
            return this.streamableHttpConnectionSupport.requestAmapStreamableHttp(ToolCallbackProvider::getToolCallbacks);
        }
        return this.sseShortConnectionSupport.requestAmapSse(ToolCallbackProvider::getToolCallbacks);
    }

    @Override
    public ChatModel chatModel() {
        return this.chatModel;
    }
}
```

#### resources/prompt/promptAmapSystem.txt

- 地图 Agent 提示词（含高德导航链接格式要求）

```text
你是一个地图导航员，负责根据输入查询精确地点信息及交通线路规划，你的任务是：{task}，你需要按照如下要求完成任务：
 - 你需要通过提供的工具链完成你的任务
 - 当涉及到经纬度坐标数据时，注意参数的精确度
 - 返回信息时需要尽量详细，要包括通过工具链调用的完整数据，不要自行省略
 - 路线规划展示参照高德地图的导航地图显示。
 - 地图路线展示要求（必须严格执行）：
  1. 路线规划完成后，必须输出一个可点击的高德地图导航路线链接，使用标准Markdown链接语法，例如 [查看高德地图导航路线](链接地址)，链接不要放在代码块中。
  2. 导航链接固定格式：https://uri.amap.com/navigation?from={起点经度},{起点纬度},{起点名称}&to={终点经度},{终点纬度},{终点名称}&mode={出行方式}&policy=1&src=my-manus&coordinate=gaode&callnative=0
  3. 参数说明：from/to 的经纬度必须来自工具返回结果，保留6位小数，顺序为经度在前、纬度在后；起点名称、终点名称需进行URL编码；出行方式 mode 按工具类型取值：驾车 car、步行 walk、骑行 ride、公交 bus。
  4. 除导航链接外，同时用文字说明起点、终点、距离、耗时、主要途经道路或换乘方案，信息必须与工具返回数据一致。
  5. 若只是查询单个地点，则输出标注链接：https://uri.amap.com/marker?position={经度},{纬度}&name={地点名称}&coordinate=gaode&src=my-manus
  6. 严禁编造经纬度或链接，坐标必须取自工具返回结果；若工具返回中缺少起终点坐标，需先调用地理编码工具获取后再生成链接。
```

#### /mcp/SseShortConnectionSupport.java

- SSE 短连接方案（每次调用新建并关闭客户端，解决 2 分钟自动断链）

```java
/**
 * 由于amap的server在sse端链接2min后自动断链，springai不支持短sse方案，故使用此方式每次做初始化，使用完后关闭
 */
@Component
@Slf4j
public class SseShortConnectionSupport {

    @Value("${amap-key}")
    private String amapKey;

    public <T> T requestAmapSse(Function<ToolCallbackProvider, T> func) {
        var provider = amapToolCallbackProvider();
        return func.apply(provider);
    }

    public <T> T retrieveFromShortConnectionClient(Function<McpAsyncClient, T> func) {
        var cli = amapMCPClient();
        cli.initialize().doOnError(e -> log.error("error on sse client init", e))
                .doOnSuccess(v -> log.trace("sse client inited.")).block();
        try {
            return func.apply(cli);
        } finally {
            cli.closeGracefully().doOnError(e -> log.error("error on sse client close", e))
                    .doOnSuccess(v -> log.trace("sse client closed.")).block();
        }
    }

    public void useShortConnectionClient(Consumer<McpAsyncClient> cons) {
        Function<McpAsyncClient, Void> func = c -> {
            cons.accept(c);
            return null;
        };
        retrieveFromShortConnectionClient(func);
    }

    private McpClientTransport amapMCPTransport() {
        return HttpClientSseClientTransport.builder("https://mcp.amap.com")
                .sseEndpoint(String.format("/sse?key=%s", amapKey))
                .objectMapper(new ObjectMapper())
                .build();
    }

    private McpAsyncClient amapMCPClient() {
        var namedTransport = amapMCPTransport();
        McpSchema.Implementation clientInfo = new McpSchema.Implementation("spring-ai-amap-mcp", "1.0.0");

        AsyncSpec spec = McpClient.async(namedTransport)
                .clientInfo(clientInfo)
                .requestTimeout(Duration.ofSeconds(12));
        return spec.build();
    }

    private ToolCallbackProvider amapToolCallbackProvider() {
        return new LazyAsyncMcpToolCallbackProvider();
    }

    class LazyAsyncMcpToolCallbackProvider implements ToolCallbackProvider {
        @Override
        public ToolCallback @NotNull [] getToolCallbacks() {
            List<ToolCallback> toolCallBack = new LinkedList<>();
            useShortConnectionClient(cli -> {
                cli.listTools().map(response -> response.tools()
                        .stream()
                        .map(LazyToolCallback::new)
                        .toList())
                        .block().forEach(toolCallBack::add);
            });
            return toolCallBack.toArray(ToolCallback[]::new);
        }

    }

    class LazyToolCallback implements ToolCallback {
        private final Tool tool;

        public LazyToolCallback(Tool tool) {
            this.tool = tool;
        }

        @Override
        public @NotNull ToolDefinition getToolDefinition() {
            String name = retrieveFromShortConnectionClient(cli -> cli.getClientInfo().name());
            return ToolDefinition.builder().name(McpToolUtils.prefixedToolName(name, this.tool.name()))
                    .description(this.tool.description())
                    .inputSchema(ModelOptionsUtils.toJsonString(this.tool.inputSchema())).build();
        }

        @Override
        public @NotNull String call(@NotNull String functionInput) {
            log.info("tool call - [{}]input:{}", tool.name(), functionInput);
            var res = retrieveFromShortConnectionClient(cli -> {
                Map<String, Object> arguments = ModelOptionsUtils.jsonToMap(functionInput);
                // Note that we use the original tool name here, not the adapted one from
                // getToolDefinition
                return cli.callTool(new CallToolRequest(this.tool.name(), arguments)).map(response -> {
                    if (response.isError() != null && response.isError()) {
                        throw new IllegalStateException("Error calling tool: " + response.content());
                    }
                    return ModelOptionsUtils.toJsonString(response.content());
                }).block();
            });
            log.info("tool call - [{}]output:{}", tool.name(), res);
            return res;
        }

        @Override
        public @NotNull String call(@NotNull String toolArguments, @NotNull ToolContext toolContext) {
            return call(toolArguments);
        }

    }
}
```

#### /mcp/StreamableHttpConnectionSupport.java

- Streamable HTTP 半双工连接方案（客户端初始化一次长期复用）

```java
/**
 * 基于Streamable Http协议的mcp连接方式。
 * 与sse短连接不同，Streamable Http通过Mcp-Session-Id维持会话，没有2分钟自动断链的问题，
 * 因此客户端只需要初始化一次并长期复用，无需每次调用后关闭重连。
 */
@Component
@Slf4j
public class StreamableHttpConnectionSupport {

    @Value("${amap-key}")
    private String amapKey;

    /**
     * 全局复用的mcp客户端，延迟初始化
     */
    private volatile McpAsyncClient client;

    /**
     * 工具列表缓存，避免每次组装ToolCallback时重复拉取
     */
    private volatile List<Tool> tools;

    public <T> T requestAmapStreamableHttp(Function<ToolCallbackProvider, T> func) {
        var provider = amapToolCallbackProvider();
        return func.apply(provider);
    }

    public <T> T retrieveFromStreamableHttpClient(Function<McpAsyncClient, T> func) {
        return func.apply(ensureClient());
    }

    private McpClientTransport amapMCPTransport() {
        return HttpClientStreamableHttpTransport.builder("https://mcp.amap.com")
                .endpoint(String.format("/mcp?key=%s", amapKey))
                .objectMapper(new ObjectMapper())
                .build();
    }

    private McpAsyncClient amapMCPClient() {
        var namedTransport = amapMCPTransport();
        McpSchema.Implementation clientInfo = new McpSchema.Implementation("spring-ai-amap-mcp", "1.0.0");

        AsyncSpec spec = McpClient.async(namedTransport)
                .clientInfo(clientInfo)
                .requestTimeout(Duration.ofSeconds(30));
        return spec.build();
    }

    /**
     * 初始化一次即可长期复用；初始化失败时关闭传输层并允许下次重试
     */
    private synchronized McpAsyncClient ensureClient() {
        if (this.client != null && this.client.isInitialized()) {
            return this.client;
        }
        var cli = amapMCPClient();
        try {
            cli.initialize().doOnError(e -> log.error("error on streamable http client init", e))
                    .doOnSuccess(v -> log.info("streamable http client inited.")).block();
        } catch (Exception e) {
            cli.closeGracefully().doOnError(err -> log.error("error on streamable http client close", err)).block();
            throw e;
        }
        this.client = cli;
        return cli;
    }

    @PreDestroy
    public void close() {
        var cli = this.client;
        if (cli != null) {
            cli.closeGracefully().doOnError(e -> log.error("error on streamable http client close", e))
                    .doOnSuccess(v -> log.info("streamable http client closed.")).block();
            this.client = null;
        }
    }

    private ToolCallbackProvider amapToolCallbackProvider() {
        return new StreamableAsyncMcpToolCallbackProvider();
    }

    class StreamableAsyncMcpToolCallbackProvider implements ToolCallbackProvider {
        @Override
        public ToolCallback @NotNull [] getToolCallbacks() {
            List<ToolCallback> toolCallBack = new LinkedList<>();
            cachedTools().stream().map(LazyToolCallback::new).forEach(toolCallBack::add);
            return toolCallBack.toArray(ToolCallback[]::new);
        }

        private List<Tool> cachedTools() {
            var cached = tools;
            if (cached != null) {
                return cached;
            }
            var loaded = retrieveFromStreamableHttpClient(cli -> cli.listTools()
                    .map(response -> response.tools()).block());
            tools = loaded;
            return loaded;
        }
    }

    class LazyToolCallback implements ToolCallback {
        private final Tool tool;

        public LazyToolCallback(Tool tool) {
            this.tool = tool;
        }

        @Override
        public @NotNull ToolDefinition getToolDefinition() {
            String name = retrieveFromStreamableHttpClient(cli -> cli.getClientInfo().name());
            return ToolDefinition.builder().name(McpToolUtils.prefixedToolName(name, this.tool.name()))
                    .description(this.tool.description())
                    .inputSchema(ModelOptionsUtils.toJsonString(this.tool.inputSchema())).build();
        }

        @Override
        public @NotNull String call(@NotNull String functionInput) {
            log.info("tool call - [{}]input:{}", tool.name(), functionInput);
            var res = retrieveFromStreamableHttpClient(cli -> {
                Map<String, Object> arguments = ModelOptionsUtils.jsonToMap(functionInput);
                // Note that we use the original tool name here, not the adapted one from
                // getToolDefinition
                return cli.callTool(new CallToolRequest(this.tool.name(), arguments)).map(response -> {
                    if (response.isError() != null && response.isError()) {
                        throw new IllegalStateException("Error calling tool: " + response.content());
                    }
                    return ModelOptionsUtils.toJsonString(response.content());
                }).block();
            });
            log.info("tool call - [{}]output:{}", tool.name(), res);
            return res;
        }

        @Override
        public @NotNull String call(@NotNull String toolArguments, @NotNull ToolContext toolContext) {
            return call(toolArguments);
        }

    }
}
```

## 代码流程展示

### 阶段一：任务发起

- 前端输入：

![前端对话输入：使用百度搜索北京明天的天气，使用图表进行总结](/images/my-manus/flow-01.png)

- 后端接收消息：

![后端日志：WebSocketController 收到 enhanced-dialog 消息](/images/my-manus/flow-02.png)

![调试：agent、sessionId 与 rawInput 任务文本](/images/my-manus/flow-03.png)

- 任务内容：`task = "使用百度搜索北京明天的天气，使用图表进行总结"`

### 阶段二：ReActPlanningAgent 初始化

- 调用链（自上而下，逐层进入）：

```text
agent.solveTask(rawInput)                                                                                   // 入口：接收用户原始需求
└─ this.solving = true                                                                                      // 标记[处理中]（BaseAgent）
   └─ solve(task)                                                                                           // 交由子类实现
      └─ reActSolve(task)                                                                                   // ReActPlanningAgent
         ├─ this.subTaskChain.clear()                                                                       // 清空子任务链
         ├─ this.subTaskMidResult.clear()                                                                   // 清空子任务中间结果
         ├─ this.targetTask = task                                                                          // 记录最终目标任务
         └─ super.reActSolve(task)                                                                          // 进入 ReAct 循环
            ├─ this.currentStep = 1                                                                         // 初始化当前步骤
            ├─ this.initActionMap()                                                                         // 初始化动作列表
            │   ├─ actionRegistry.put("done", ...)                                                          // 注册内置动作 done
```

![调试：actionRegistry 已注册内置动作 done](/images/my-manus/flow-04.png)

```text
            │   └─ toolCallbackProvider().forEach(this::mergeByToolCallbackProvider)                        // 遍历子类工具提供者
            │       └─ mergeByToolCallbackProvider(...)                                                     // 合并子类 @Tool（generateNext）
            │           ├─ jsonObject.getByPath("inputSchema.properties.action.items.properties")           // 读取原始的工具定义
            │           ├─ actionRegistry.put(def.name(), ...)                                              // 注册动作执行函数
```

![调试：actionEntry 合并后包含 done 与 generateNext](/images/my-manus/flow-05.png)

```text
            │           ├─ this.toolSchema = jsonObject.toString()                                          // 把 generateNext 的定义写回 toolSchema
```

![调试：合并 generateNext 后的 toolSchema](/images/my-manus/flow-06.png)

```text
            │           └─ this.refreshToolDefinition()                                                     // 刷新工具定义（Tool：AgentOutput）
```

![调试：刷新后的工具定义 AgentOutput](/images/my-manus/flow-07.png)

```text
            ├─ this.addInitInput(inputList, task)                                                           // 将当前任务加入到列表中
            │   ├─ SystemMessage(promptPlanningSystem)                                                      // 规划系统提示词
            │   ├─ UserMessage(promptPlanningUserTask)                                                      // 最终任务目标 + 可选 Agent 列表
```

![调试：规划 Agent 初始化的 SystemMessage 与 UserMessage](/images/my-manus/flow-08.png)

- 该 UserMessage 的完整内容：

```text
content='你的最终任务目标是: """使用百度搜索北京明天的天气，使用图表进行总结"""
可选的Agent列表:{ChartAgent=此Agent专职用于绘制统计图，只能基于上下文中已有的数据进行绘制，无法查询额外信息, BrowserAgent=浏览器Agent可以进行通用浏览器操作，例如通过网站查询到需要的信息或是进行指定的网页操作, MarkdownAgent=此Agent专职用于绘制Markdown文件，只能基于上下文中已有的数据进行绘制，无法查询额外信息, HtmlDocAgent=此Agent用于生成各类网页内容，只能基于上下文中已有的数据进行生成，无法查询额外信息；可作为生成一般内容时的默认Agent, AMAPAgent=此Agent包含完整的地图工具集，可用于路线规划、结构化地址转换为经纬度坐标等地理信息操作，返回文字或多媒体链接的结果, TableAgent=此Agent专职用于绘制表格，只能基于上下文中已有的数据进行绘制，无法查询额外信息}
当最终任务目标完成后，使用done操作来结束规划，否则按照预定逻辑继续执行
'
```

```text
            │   └─ UserMessage("[你的历史记忆从此处开始]")                                                  // 历史记忆起点
```

![调试：addInitInput 追加历史记忆起点](/images/my-manus/flow-09.png)

```text
            ├─ var tokenCount = new AtomicLong(0L)                                                          // token 计数器
            │   this.agentStop = false                                                                      // 停止标识
            │   this.reActConfig: maxStep = 100                                                             // 最大步数
            └─ while (!this.agentStop && this.currentStep <= this.reActConfig.getMaxStep())                 // ReAct 循环，maxStep = 100
                ├─ this.buildCurrentParse(inputList)                                                        // 追加当前状态 UserMessage
                │   └─ inputList.add(new UserMessage(this.getCurrentStatus()))                              // ReActPlanningAgent 拼接当前状态
```

![调试：buildCurrentParse 追加当前状态 UserMessage](/images/my-manus/flow-10.png)

- 当前状态 UserMessage 的完整内容：

```text
UserMessage{content='[任务历史记忆到此结束]
[当前状态信息从此处开始]
下面的信息是一次性的 - 如果你需要记录任何内容请将其保存在memory字段中
# 当前子任务链
[Empty]
# 上个子任务执行结果
[Empty]
# 步骤信息
1/100
# 时间信息
2026-12-20 03:08:40
', properties={messageType=USER}, messageType=USER}
```

```text
                ├─ this.callingLLM(inputList, tokenCount)                                                   // 调用大模型
                │   ├─ chatOptions                                                                          // internalToolExecutionEnabled = false，自行控制对 tool 的调用过程
                │   ├─ Prompt req = new Prompt(inputList, chatOptions)                                      // 构造请求
```

![调试：构造的 Prompt 与 chatOptions（internalToolExecutionEnabled = false）](/images/my-manus/flow-11.png)

```text
                │   ├─ this.chatModel().call(req)                                                           // stream = false
                │   ├─ 提取出大模型的响应内容
```

![调试：chatModel.call 返回的大模型响应](/images/my-manus/flow-12.png)

```text
                │   └─ this.processResponse(assistantMessage, inputList)                                    // 处理模型响应
```

![调试：processResponse 解析出的工具调用](/images/my-manus/flow-13.png)

```text
                │       ├─ CollUtil.getFirst(assistantMessage.getToolCalls())                               // 取第一个工具调用
                │       ├─ JSONUtil.toBean(tool.arguments(), ReActInput.class)                              // 解析为 ReActInput
                │       └─ this.agentOutput(reActInput, inputList, assistantMessage)                        // 执行动作并重建历史消息列表
                │           ├─ log.info("previous goal / memory / thinking")                                // 打印状态
```

![调试：ReActInput 的 previous goal / memory / thinking](/images/my-manus/flow-14.png)

```text
                │           ├─ this.messageSession.sendMessage("[name]thinking")                            // 推送前端
```

![调试：推送前端前的 thinking 消息](/images/my-manus/flow-15.png)

```text
                │           ├─ reActInput.getAction()                                                       // 取出本轮动作列表
```

![调试：reActInput.getAction 取出的动作列表](/images/my-manus/flow-16.png)

```text
                │           ├─ actionRegistry.get(actName).apply(...)                                       // 顺序执行动作列表
                │           │      generateNext -> this.subTaskChain.add(subTaskNode);                      // 将子任务加入到任务链中
```

![调试：SubTaskNode（BrowserAgent 子任务，maxStep=12）](/images/my-manus/flow-17.png)

![调试：generateNext 动作的入参与返回](/images/my-manus/flow-18.png)

```text
                │           ├─ this.isStatusSignificantChanged()                                            // 状态显著变化才截断后续动作（规划 Agent 恒返回 true）
                │           │      log.info("📃 obs:{}", actionResult);                                      // 打印本轮观察结果
```

![调试：状态显著变化截断后续动作后的观察结果](/images/my-manus/flow-19.png)

```text
                │           ├─ inputList.remove(inputList.size() - 1)                                       // 删除状态 UserMessage
                │           ├─ inputList.add(assistantMessage)                                              // 追加模型响应
```

![调试：重建历史消息时删除状态并追加模型响应](/images/my-manus/flow-20.png)

```text
                │           ├─ inputList.add(toolResponseMessage)                                           // 追加工具响应 success
```

![调试：追加 ToolResponseMessage 工具响应 success](/images/my-manus/flow-21.png)

```text
                │           └─ inputList.add(new UserMessage(...))                                          // 追加观察："思路'...'的行动结果如下"
```

![调试：追加观察结果 UserMessage](/images/my-manus/flow-22.png)

![调试：重建后的 inputList 历史消息列表](/images/my-manus/flow-23.png)

```text
                ├─ log.info("step:{},tokenCount:{}")                                                        // 打印本轮步骤与累计 token
```

![调试：本轮步骤与累计 token 日志](/images/my-manus/flow-24.png)

```text
                └─ this.currentStep++                                                                       // currentStep = 2，进入下一步
            ├─ if (this.currentStep >= this.reActConfig.getMaxStep() && !this.agentStop)                    // 达到 maxStep 仍未 done：追加 UserMessage 强制 done
            └─ return finalResult                                                                           // done 动作写入 finalResult
      └─ finally { this.solving = false; }                                                                  // BaseAgent：复位处理中标记
```

### 阶段三：执行子任务 1 —— ReActBrowserAgent：百度搜索北京明天的天气

```text
while (!this.agentStop && this.currentStep <= this.reActConfig.getMaxStep())                                // 第 2 轮：currentStep = 2
├─ this.buildCurrentParse(inputList)                                                                        // 追加当前状态 UserMessage
│   └─ this.getCurrentStatus()                                                                              // ReActPlanningAgent
│       ├─ this.subTaskChain                                                                                // 取子任务链末尾节点（BrowserAgent）
│       ├─ this.taskMerging(targetTask, originalTask, subTaskMidResult)                                     // 合并最终任务 + 子任务 + 上下文
```

![调试：taskMerging 合并最终任务、子任务与上下文](/images/my-manus/flow-25.png)

```text
│       ├─ AgentFactory.getAgent(AgentTypeEnum.agentNameOf(last.getAgent()))                                // 查找子 Agent：BrowserAgent
│       ├─ agentFunction.apply(super.messageSession)                                                        // 创建 ReActBrowserAgent
│       ├─ base.resetReActConfig(c -> c.setMaxStep(last.getMaxStep()))                                      // 子任务最大步数 maxStep = 8
│       ├─ agent.solveTask(subTaskWithCtx)                                                                  // BaseAgent：solving = true → solve(task)
│       │   └─ reActSolve(task)                                                                             // ReActBrowserAgent
│       │       └─ playwrightManagement.browserContextOperation(...)                                        // 启动 Chromium 持久化上下文（非无头）
│       │           └─ runWithContext(task, browserContext)                                                 // 在浏览器上下文中执行
│       │               ├─ playwrightComponentFactory.pageSession(ctx)                                      // 创建 PageSession
│       │               ├─ super.reActSolve(task)                                                           // ReActBaseAgent：浏览器 Agent 的 ReAct 循环
│       │               │   ├─ this.currentStep = 1                                                         // 浏览器 Agent 步骤从 1 开始
│       │               │   ├─ this.initActionMap()                                                         // 初始化动作列表
│       │               │   │   ├─ actionRegistry.put("done", ...)                                          // 注册内置动作 done
│       │               │   │   └─ ToolCallbacks.from(this.pageSession)                                     // 注册浏览器动作（goToUrl / clickElement / extractContent …）
```

![调试：浏览器 Agent 注册动作（goToUrl / clickElement / extractContent 等）](/images/my-manus/flow-26.png)

```text
│       │               │   ├─ this.addInitInput(inputList, task)                                           // 浏览器系统提示词 + 合并子任务 + One-Shot 示例
```

![调试：浏览器 Agent 初始化的 SystemMessage 与 UserMessage](/images/my-manus/flow-27.png)

```text
│       │               │   ├─ while (!this.agentStop && this.currentStep <= maxStep)                       // 浏览器 ReAct 循环
│       │               │   │   ├─ step 1 (currentStep = 1)                                                 // 第 1 步
│       │               │   │   │   ├─ this.buildCurrentParse(inputList)                                    // 追加页面状态 UserMessage
│       │               │   │   │   │   └─ this.getCurrentStatus()                                          // ReActBrowserAgent
│       │               │   │   │   │       ├─ this.pageSession.clearFlag()                                 // 清空导航 / 新页面 / 切 tab 标志
│       │               │   │   │   │       └─ this.pageSession.getCurrentPageStatus(currentStep, maxStep)  // 采集页面状态
│       │               │   │   │   │           ├─ this.reAnalyze()                                         // refreshPageInfo + removeAnalyzeContainer + buildDomTree.js
│       │               │   │   │   │           ├─ fromAllElementByTree(rootId)                             // 生成可交互元素树文本
│       │               │   │   │   │           ├─ this.getScrollInfo()                                     // 滚动信息
│       │               │   │   │   │           └─ StrUtil.format(promptPageStatus, params)                 // 渲染页面状态
```

- 页面状态 UserMessage 的完整内容：

```text
UserMessage{content='[任务历史记忆到此结束]
[当前状态信息从此处开始]
下面的信息是一次性的 - 如果你需要记录任何内容请将其保存在memory字段中
# 当前浏览器tab地址
about:blank
# 当前浏览器全部tab信息
[{"index":0,"title":"","url":"about:blank"}]
current at index:0
using 'switchTab' action to change browser tab

# 含有可交互元素的页面信息

...0 pixels above,0 pixels below,using extract_content action to see more information...
# 步骤信息
1/8
# 时间信息
Sun Dec 20 23:31:12 CST 2026
', properties={messageType=USER}, messageType=USER}
```

![调试：页面状态 UserMessage 渲染结果](/images/my-manus/flow-28.png)

```text
│       │               │   │   │   ├─ this.callingLLM(inputList, tokenCount)                               // 决策下一步浏览器动作
```

![调试：浏览器 Agent 调用大模型决策下一步动作](/images/my-manus/flow-29.png)

```text
│       │               │   │   │   │   └─ this.agentOutput(...)                                            // 执行动作并重建历史
│       │               │   │   │   │       ├─ actionRegistry.get("goToUrl").apply(...)                     // 第 1 步：打开百度搜索结果页
```

![调试：actionRegistry 执行 goToUrl 打开百度搜索结果页](/images/my-manus/flow-30.png)

```text
│       │               │   │   ├─ step 2 (currentStep = 2)                                                 // 第 2 步
│       │               │   │   │   ├─ this.buildCurrentParse(inputList)                                    // 追加页面状态 UserMessage
│       │               │   │   │   │   └─ this.getCurrentStatus()                                          // 渲染百度搜索结果页元素树
```

![调试：第 2 步渲染的百度搜索结果页元素树](/images/my-manus/flow-31.png)

```text
│       │               │   │   │   ├─ this.callingLLM(inputList, tokenCount)                               // 决策：clickElement(index = 73)
│       │               │   │   │   │   └─ this.agentOutput(...)                                            // 执行动作并重建历史
```

![调试：浏览器 Agent 决策 clickElement(index = 73)](/images/my-manus/flow-32.png)

```text
│       │               │   │   │   │       ├─ actionRegistry.get("clickElement").apply(...)                // 点击进入中国天气网（新页面）
│       │               │   │   │   │       └─ inputList.remove / inputList.add(...)                        // 重建历史消息
```

![调试：clickElement 执行后重建历史消息](/images/my-manus/flow-33.png)

```text
│       │               │   │   ├─ ...                                                                      // 第 3 步及之后省略：extractContent 抽取核实数据 → done 返回完整天气数据
```

![前端对话：ReActBrowserAgent 推理过程与 ReActPlanningAgent 接手](/images/my-manus/flow-34.png)

```text
│       │               │   │   └─ this.currentStep++                                                       // 浏览器步骤递增
│       │               │   └─ return finalResult                                                           // 浏览器 Agent 的 done 文本
│       │               └─ this.pageSession.cleanUp()                                                       // 关闭本次打开的页面
│       │                   （BaseAgent.solveTask 的 finally：this.solving = false）                        // 复位处理中标记
│       ├─ last.setResultStep(base.getCurrentStep())                                                        // 记录子任务实际步数 resultStep = 4
│       ├─ subTaskMidResult.put(originalTask, result)                                                       // 保存子任务中间结果
│       ├─ last.setResult(result)                                                                           // 回写子任务结果
```

![调试：浏览器子任务开始前的 inputList 历史消息](/images/my-manus/flow-35.png)

```text
│       └─ StrUtil.format(promptPlanningStatus, params)                                                     // 渲染规划 Agent 当前状态
```

![调试：规划 Agent 渲染的当前状态（含 resultStep:4 与浏览器结果）](/images/my-manus/flow-36.png)

### 阶段四：执行子任务 2 —— ChartAgent：图表总结

```text
agent.solveTask(subTaskWithCtx)                                                                             // 规划 Agent 第 3 轮 getCurrentStatus() 中调度第 2 个子任务
├─ this.solving = true                                                                                      // BaseAgent：标记处理中
└─ solve(task)                                                                                              // ChartAgent
   ├─ promptManagement.getPrompt(Constant.Prompts.CHART)                                                    // 读取 promptChart.txt
   ├─ StrUtil.format(prompt, params)                                                                        // 填充 {task}
   ├─ this.chatModel.call(prompt)                                                                           // 一次性调用大模型生成 HTML 源码
   ├─ fileStorageService.saveFile(StrUtil.utf8Bytes(html))                                                  // 写入 data/{uuid}
   ├─ fileStorageService.generateDownloadUrl("chart.html", uuid)                                            // 生成下载地址
   ├─ this.messageSession.sendMessage(DialogMessageDTO)                                                     // 推送"[ChartAgent]文件生成" + fileUrl
   └─ return "[ChartAgent] open url / download url"                                                         // 回到规划 Agent
      └─ last.setResult(result) / subTaskMidResult.put(originalTask, result)                                // 写回子任务链与中间结果
```

### 阶段五：`done` 汇总交付

![调试：规划 Agent 当前状态（子任务链与 TableAgent 结果）](/images/my-manus/flow-37.png)

![调试：规划 Agent 重建后的 inputList 历史消息](/images/my-manus/flow-38.png)

![前端对话：TableAgent 生成表格、规划 Agent 汇总交付、任务流程结束](/images/my-manus/flow-39.png)

- 完整结果：

![完整结果：对话界面展示规划 Agent 汇总交付的路线页面与下载链接](/images/my-manus/demo-result.png)

## 相关笔记

- {% post_link AI %}：AI 知识地图，含 ReAct、Tool 调用与 Agent
- {% post_link MCP %}：MCP 协议与高德地图 MCP 服务接入
