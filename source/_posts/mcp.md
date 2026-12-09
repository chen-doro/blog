---
title: mcp
date: 2026-12-09 17:39:34
tags: [Spring AI, MCP]
categories: [学习笔记, AI]
description: Spring AI 集成 MCP 的实操笔记：Client 与 Server 都按「依赖 - 配置 - 工具」落地，并覆盖在线服务的 SSE / Streamable-HTTP 接入与自建服务的多模块打包。
---

官方参考文档：[Spring AI MCP Overview](https://docs.spring.io/spring-ai/reference/1.0/api/mcp/mcp-overview.html)

- 客户端示例：[mcp-poc](https://gitee.com/kaoyajun/mcp-poc.git)
- 分支 demo：SSE 接入
- 分支 demo-streamableHTTP：Streamable-HTTP 接入
- 服务端示例：[mcp-server-poc](https://gitee.com/kaoyajun/mcp-server-poc.git)

## 整体思路

- 两条主线：Client（把外部服务接进来）- Server（把自己的能力暴露出去）
- 每个部分统一三步：依赖（starter）- 配置（yaml / json）- 工具（代码注册）
- 在线服务（如高德）：不能只写 url，必须用代码构建 transport
- 自建服务（如 itcast）：SSE 常驻在线 | Stdio 由客户端拉起进程

## MCP Client

### 依赖

```xml
<dependency>
  <groupId>org.springframework.ai</groupId>
  <artifactId>spring-ai-starter-mcp-client-webflux</artifactId>
</dependency>
```

### 配置

- yaml：开启客户端，sse 类型在此直接写地址，stdio 类型交给独立的 json 文件
- `type: ASYNC` 时的 `server1` 对应本地 8101 端口的 MCP Server
- stdio 类型的服务（如 `itcast-mcp-server`）统一在 `mcp-servers.json` 中声明

```yaml
spring:
  ai:
    mcp:
      client:
        enabled: true # 启用mcp客户端
        name: ${spring.application.name} # 客户端名称
        version: 1.0.0 # 版本号
        request-timeout: 30s # 请求超时时间
        toolcallback:
          enabled: true # 开启工具回调功能
        stdio:
          servers-configuration: classpath:mcp-servers.json # mcp服务器配置文件
        type: ASYNC # 服务类型，指定为异步，支持 SYNC 和 ASYNC
        sse:
          connections:
            server1:
              url: http://localhost:8101 # 指定MCP Server服务器地址
#            server2:
#              url: http://localhost:8201 # 指定MCP Server服务器地址
```

`mcp-servers.json`（Windows 下命令写 `npx.cmd`）：

```json
{
  "mcpServers": {
    "playwright": {
      "command": "npx.cmd",
      "args": ["-y", "@executeautomation/playwright-mcp-server"]
    },
    "amap-maps": {
      "command": "npx.cmd",
      "args": ["-y", "@amap/amap-maps-mcp-server"],
      "env": {
        "AMAP_MAPS_API_KEY": "amapKey（在 https://lbs.amap.com/dev/key 申请）"
      }
    },
    "redis": {
      "command": "npx.cmd",
      "args": ["-y", "@modelcontextprotocol/server-redis", "redis://:pdw@127.0.0.1:6379"]
    },
    "itcast-mcp-server": {
      "command": "java.exe 所在路径",
      "args": [
        "-Dfile.encoding=utf-8",
        "-jar",
        "itcast-mcp-server-stdio-1.0-SNAPSHOT.jar 所在路径"
      ]
    }
  }
}
```

上面对应的 npm 全局安装命令：

- 控制浏览器：`npm install -g @executeautomation/playwright-mcp-server`

![安装 playwright-mcp-server](/images/ai-notes/mcp-1.png)

- 高德地图服务（查找 ip 所在地）：`npm install -g @amap/amap-maps-mcp-server`（[key 申请](https://lbs.amap.com/dev/key)）

![安装 amap-maps-mcp-server](/images/ai-notes/mcp-2.png)

- Redis 操作工具：`npm install -g @modelcontextprotocol/server-redis`

![安装 server-redis](/images/ai-notes/mcp-3.png)

### 工具接入

把 MCP 的工具回调挂到 `ChatClient` 的默认工具上：

```java
/**
 * 创建并返回一个ChatClient的Spring Bean实例。
 *
 * @param builder 用于构建ChatClient实例的构建者对象
 * @return 构建好的ChatClient实例
 */
@Bean
public ChatClient chatClient(ChatClient.Builder builder,
                             ToolCallbackProvider provider
                            ) {
    return builder
    .defaultSystem(SYSTEM_PROMPT) // 设置默认的系统角色
    .defaultToolCallbacks(provider.getToolCallbacks()) // 设置默认的工具
    .build();
}
```

调试可见 `provider.getToolCallbacks()` 已注入多个 `AsyncMcpToolCallback`（每个 MCP 服务对应一个）：

![ToolCallbackProvider 注入的工具回调](/images/ai-notes/mcp-4.png)

## MCP Server

### 依赖

```xml
<dependency>
  <groupId>org.springframework.ai</groupId>
  <artifactId>spring-ai-starter-mcp-server-webflux</artifactId>
</dependency>
```

### 配置

```yaml
spring:
  application:
    name: my-spring-ai-mcp-server
  ai:
    mcp:
      server:
        enabled: true # 启用mcp服务端
        name: ${spring.application.name}
        version: 1.0.0
        type: ASYNC # 服务类型 异步，支持 SYNC 和 ASYNC
```

### 编写工具

- 用 `@Tool` / `@ToolParam` 声明对外提供的方法
- 返回数据由 `dto/WeatherDTO.java` 承载

```java
@Service
public class WeatherService {

    @Tool(description = "根据城市id查询天气信息")
    public WeatherDTO getWeather(@ToolParam(description = "城市id") String cityId) {
        // 通过http请求获取天气信息，并且通过json数据解析为WeatherDTO对象
        String url = "http://t.weather.itboy.net/api/weather/city/" + cityId;
        ...
        return WeatherDTO.builder()
        ...
        .build();
    }
}
```

再把工具注册成 Spring Bean：

```java
/**
 * 申明对外提供服务的工具
 */
@Bean
public List<ToolCallback> weatherTools(WeatherService weatherService) {
    return List.of(ToolCallbacks.from(weatherService));
}
```

效果验证：聊天接口询问「查询北京天气，id为 101010100」，模型自动调用天气工具：

![天气工具调用效果](/images/ai-notes/mcp-5.png)

## 在线 MCP 服务

- 结论：在线服务不能通过 url 配置，只能通过代码集成
- 依赖沿用 MCP Client 的 `spring-ai-starter-mcp-client-webflux`，差异只在 transport 的构建方式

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

## 实现自己的 MCP 服务

- 与上文 MCP Server 同一套骨架，按「依赖 - 配置 - 工具」走一遍

### 依赖

```xml
<dependency>
  <groupId>org.springframework.ai</groupId>
  <artifactId>spring-ai-starter-mcp-server-webflux</artifactId>
</dependency>
```

### 配置

两种运行方式只差这一段 yaml：

- SSE：常驻在线服务，配置与上文 MCP Server 相同

```yaml
spring:
  ai:
    mcp:
      server:
        enabled: true
        name: ${spring.application.name}
        version: 1.0.0
        type: ASYNC # 服务类型 异步，支持 SYNC 和 ASYNC
```

- Stdio：`java -jar xxx.jar` 由客户端以进程方式拉起

```yaml
spring:
  main:
    web-application-type: none
    banner-mode: off # 关闭banner，否在会影响调用
  application:
    name: itcast-mcp-server
  ai:
    mcp:
      server:
        enabled: true
        name: ${spring.application.name}
        version: 1.0.0
        type: SYNC # 服务类型 同步，支持 SYNC 和 ASYNC
logging:
  pattern:
    console: # 关闭控制台日志输出
```

### 编写工具

业务工具（封装 MCP 服务）：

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

SSE 与 Stdio 注册工具的代码相同：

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

- 用 `spring-boot-maven-plugin` 的 `repackage` 打成可执行 jar
- 在 Maven 生命周期中执行 `package`（工程拆分为 service / sse / stdio 多模块）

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

![Maven package 打包多模块工程](/images/ai-notes/mcp-6.png)
