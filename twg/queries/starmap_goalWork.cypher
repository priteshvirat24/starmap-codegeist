MATCH (item:JiraWorkItem)-[:jira_work_item_contributes_to_atlassian_goal]->(goal:AtlassianGoal)
RETURN goal, collect(DISTINCT item) AS items
