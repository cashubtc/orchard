export const SERVICE_CONNECTIONS_QUERY = `{
    service_connections {
        service
        source
        enabled
        fields {
            name
            value
            hidden
            variable
        }
    }
}`;
