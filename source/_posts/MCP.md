---
title: MCP
date: 2026-12-09 17:50:46
tags: [MCP, Spring AI, Java]
categories: [学习笔记, AI]
description: 基于 Spring AI 的 MCP 实践：客户端接入 stdio 与 HTTP 服务、服务端暴露工具、SSE 与 Streamable-HTTP 传输，以及自定义 MCP 服务和打包方式。
---

## 参考资料

- 官方文档：[Spring AI MCP Overview](https://docs.spring.io/spring-ai/reference/1.0/api/mcp/mcp-overview.html)
- 客户端 + 服务端示例：[mcp-poc](https://gitee.com/kaoyajun/mcp-poc.git)
- 服务端示例：[mcp-server-poc](https://gitee.com/kaoyajun/mcp-server-poc.git)

## 在线 MCP 服务处理

- 示例项目：`mcp-poc` 把客户端与服务端放在同一个工程中，可一体化运行
- SSE：`demo` 分支
- Streamable-HTTP：`demo-streamableHTTP` 分支

## MCP Client

- 依赖：`spring-ai-starter-mcp-client-webflux`
- 本地服务：通过 `mcp-servers.json` 注册启动命令，以 stdio 方式拉起
- 远程服务：通过代码注册 `McpClientTransport`，支持 SSE 与 Streamable-HTTP
- 工具回调：开启后，MCP 服务提供的工具会交给模型调用

### 安装本地 MCP Server

- 控制浏览器：`npm install -g @executeautomation/playwright-mcp-server`
- 高德地图（查找 IP 所在地）：`npm install -g @amap/amap-maps-mcp-server`
- Redis 操作：`npm install -g @modelcontextprotocol/server-redis`

![通过聊天接口调用 Playwright MCP 打开网页并总结内容](/images/mcp/playwright-install.png)

- 调用效果：模型调用 Playwright 工具打开 `https://www.itcast.cn`，再总结页面内容

![通过聊天接口调用高德地图 MCP 查询 IP 所在地](/images/mcp/amap-install.png)

- 调用效果：查询 IP `223.11.151.238`，返回「山西省太原市」

![通过聊天接口调用 Redis MCP 写入键值](/images/mcp/redis-install.png)

- 调用效果：把 `test_ai = 123` 写入 Redis，可在 RESP.app 中看到结果

### 引入依赖

```xml
<dependency>
  <groupId>org.springframework.ai</groupId>
  <artifactId>spring-ai-starter-mcp-client-webflux</artifactId>
</dependency>
```

### 客户端配置

```yaml
spring:
  ai:
    mcp:
      client:
        enabled: true # 启用 MCP 客户端
        name: ${spring.application.name} # 客户端名称
        version: 1.0.0 # 版本号
        request-timeout: 30s # 请求超时时间
        toolcallback:
          enabled: true # 开启工具回调
        stdio:
          servers-configuration: classpath:mcp-servers.json # MCP 服务器配置文件
        type: ASYNC # 服务类型：SYNC | ASYNC
        sse:
          connections:
            server1:
              url: http://localhost:8101 # MCP Server 地址
```

### 本地服务注册

- `stdio` 方式通过 `mcp-servers.json` 描述启动命令，`env` 用于传入 API Key 等环境变量
- 高德 Key 申请：[https://lbs.amap.com/dev/key](https://lbs.amap.com/dev/key)
- Redis 连接串中的密码按本地实例替换
- `itcast-mcp-server` 通过 `java -jar` 启动，同样属于 stdio 方式

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx.cmd",
      "args": [
        "-y",
        "@executeautomation/playwright-mcp-server"
      ]
    },
    "amap-maps": {
      "command": "npx.cmd",
      "args": [
        "-y",
        "@amap/amap-maps-mcp-server"
      ],
      "env": {
        "AMAP_MAPS_API_KEY": "你的高德Key"
      }
    },
    "redis": {
      "command": "npx.cmd",
      "args": [
        "-y",
        "@modelcontextprotocol/server-redis",
        "redis://:password@127.0.0.1:6379"
      ]
    },
    "itcast-mcp-server": {
      "command": "C:\\path\\to\\java.exe",
      "args": [
        "-Dfile.encoding=utf-8",
        "-jar",
        "D:\\path\\to\\itcast-mcp-server-stdio-1.0-SNAPSHOT.jar"
      ]
    }
  }
}
```

### 绑定 ChatClient

- 通过 `ToolCallbackProvider` 把 MCP 工具注入 `ChatClient`，模型即可在对话中自动调用

```java
/**
 * 创建并返回一个 ChatClient 的 Spring Bean。
 *
 * @param builder  用于构建 ChatClient 的构建者对象
 * @param provider 提供 MCP 工具回调
 * @return 构建好的 ChatClient 实例
 */
@Bean
public ChatClient chatClient(ChatClient.Builder builder,
                             ToolCallbackProvider provider) {
    return builder
            .defaultSystem(SYSTEM_PROMPT) // 设置默认的系统角色
            .defaultToolCallbacks(provider.getToolCallbacks()) // 设置默认的工具
            .build();
}
```

![调试查看 getToolCallbacks 返回的工具列表](/images/mcp/client-toolcallbacks.png)

- 调试结果：`provider.getToolCallbacks()` 返回 `ToolCallback[62]`，说明多个 MCP 服务的工具都已注册

## MCP Server

- 依赖：`spring-ai-starter-mcp-server-webflux`
- 配置：开启 `spring.ai.mcp.server`，`type` 可选 `SYNC` 或 `ASYNC`

```xml
<dependencies>
  <dependency>
    <groupId>org.springframework.ai</groupId>
    <artifactId>spring-ai-starter-mcp-server-webflux</artifactId>
  </dependency>
</dependencies>
```

```yaml
spring:
  application:
    name: my-spring-ai-mcp-server
  ai:
    mcp:
      server:
        enabled: true # 启用 MCP 服务端
        name: ${spring.application.name}
        version: 1.0.0
        type: ASYNC # 服务类型：SYNC | ASYNC
```

### 编写工具

- 工具方法用 `@Tool` 声明能力，参数用 `@ToolParam` 描述
- 示例：`WeatherService` 请求天气接口并解析为 `WeatherDTO`

```java
@Service
public class WeatherService {

    @Tool(description = "根据城市id查询天气信息")
    public WeatherDTO getWeather(@ToolParam(description = "城市id") String cityId) {
        // 通过 http 请求获取天气信息，并通过 json 解析为 WeatherDTO
        String url = "http://t.weather.itboy.net/api/weather/city/" + cityId;
        ...
        return WeatherDTO.builder()
                ...
                .build();
    }
}
```

```java
/**
 * 声明对外提供服务的工具
 */
@Bean
public List<ToolCallback> weatherTools(WeatherService weatherService) {
    return List.of(ToolCallbacks.from(weatherService));
}
```

![通过聊天接口调用天气工具查询北京天气](/images/mcp/server-weather-tools.png)

- 调用效果：问题中带上城市 id `101010100`，工具返回北京市的天气信息

## 在线 MCP 服务接入

- 限制：在线 MCP 服务不能只配置 URL，需要在代码中注册传输层
- SSE：通过 `HttpClientSseClientTransport` 连接
- Streamable-HTTP：通过 `HttpClientStreamableHttpTransport` 连接

### SSE

```java
@Configuration
public class McpConfig {
    /**
     * 高德地图 MCP 服务
     */
    @Bean
    public List<NamedClientMcpTransport> amapMcpClientTransport() {
        McpClientTransport transport = HttpClientSseClientTransport
                .builder("https://mcp.amap.com")
                .sseEndpoint("/sse?key=" + amapKey)
                .objectMapper(new ObjectMapper())
                .build();
        return List.of(new NamedClientMcpTransport("amap", transport));
    }
}
```

### Streamable-HTTP

```java
@Configuration
public class McpConfig {
    /**
     * 高德地图 MCP 服务（Streamable HTTP）
     */
    @Bean
    public List<NamedClientMcpTransport> amapMcpClientTransport() {
        McpClientTransport transport = HttpClientStreamableHttpTransport
                .builder("https://mcp.amap.com")
                .endpoint("/mcp?key=" + amapKey)
                .objectMapper(new ObjectMapper())
                .build();
        return List.of(new NamedClientMcpTransport("amap", transport));
    }
}
```

## 自定义 MCP 服务

### 封装工具

- 业务能力封装在普通 Service 中，用 `@Tool` 暴露为 MCP 工具

```java
@Service
public class ItcastService {

    @Tool(description = "根据城市查询开班计划")
    public String queryClassPlanByCity(@ToolParam(description = "城市名称，如：上海，广州") String cityName) {
        var url = "https://www.itheima.com/include/classplan/mclassPlan/m_class_plan.json";
        ...
        return JSONUtil.toJsonStr(result);
    }

    @Tool(description = "根据学科名称查询开班计划")
    public String queryClassPlanBySubject(@ToolParam(description = "学科名称，如：javaee、python、Linux") String subjectName) {
        var url = "https://www.itheima.com/include/classplan/mclassPlan/m_subject_class_plan.json";
        ...
    }
}
```

### SSE 方式

- 依赖与 MCP Server 相同，保持 WebFlux 运行
- 注册工具 Bean 后，通过 SSE 端点对外提供服务

```xml
<dependency>
  <groupId>org.springframework.ai</groupId>
  <artifactId>spring-ai-starter-mcp-server-webflux</artifactId>
</dependency>
```

```yaml
spring:
  ai:
    mcp:
      server:
        enabled: true
        name: ${spring.application.name}
        version: 1.0.0
        type: ASYNC # 服务类型：SYNC | ASYNC
```

```java
@Configuration
public class McpConfig {
    /**
     * 注册工具
     */
    @Bean
    public List<ToolCallback> tools(ItcastService itcastService) {
        return List.of(ToolCallbacks.from(itcastService));
    }
}
```

### Stdio 方式

- 通过 `java -jar xxx.jar` 启动，由客户端以进程方式调用
- 需要关闭 Web 环境和 banner，并关闭控制台日志，避免污染标准输出

```yaml
spring:
  main:
    web-application-type: none
    banner-mode: off # 关闭 banner，否则会影响调用
  application:
    name: itcast-mcp-server
  ai:
    mcp:
      server:
        enabled: true
        name: ${spring.application.name}
        version: 1.0.0
        type: SYNC # 服务类型：SYNC | ASYNC
logging:
  pattern:
    console: # 关闭控制台日志输出
```

```java
@Configuration
public class McpConfig {
    /**
     * 注册工具
     */
    @Bean
    public List<ToolCallback> tools(ItcastService itcastService) {
        return List.of(ToolCallbacks.from(itcastService));
    }
}
```

### 打包

- 多模块工程由 `service - sse - stdio` 组成，分别承载业务工具与两种传输方式
- 使用 `spring-boot-maven-plugin` 的 `repackage` 打成可执行 jar

```xml
<build>
  <plugins>
    <plugin>
      <groupId>org.springframework.boot</groupId>
      <artifactId>spring-boot-maven-plugin</artifactId>
      <executions>
        <execution>
          <goals>
            <goal>repackage</goal>
          </goals>
        </execution>
      </executions>
    </plugin>
  </plugins>
</build>
```

![Maven 打包 itcast-mcp-server 多模块工程](/images/mcp/server-package.png)

## 相关笔记

- {% post_link AI %}：AI 知识地图，含 Tool 调用、Agent 与 MCP 协议的位置
